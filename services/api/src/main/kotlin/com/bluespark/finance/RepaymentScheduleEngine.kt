package com.bluespark.finance

import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate

data class RepaymentInstalment(
    val number: Int, val dueDate: LocalDate,
    val principalPesewas: Long, val interestPesewas: Long,
    val paymentPesewas: Long, val principalBalancePesewas: Long
)
data class ScheduleResult(
    val contractualMonthDefinition: String,
    val disbursementDate: LocalDate,
    val firstDueDate: LocalDate,
    val lastDueDate: LocalDate,
    val instalments: List<RepaymentInstalment>,
    val principalPesewas: Long,
    val interestPesewas: Long,
    val totalRepaymentPesewas: Long
)
/**
 * Contractual due dates are set from the ACTUAL disbursement date.
 * Weekly = termMonths * 4 and every due date is seven calendar days later.
 * Monthly = termMonths and plusMonths from the original date, avoiding drift.
 * Last row reconciles all pesewas. No arbitrary 28-day calendar month assumption.
 */
class RepaymentScheduleEngine(private val quoteEngine: LoanQuoteService = LoanQuoteService()) {
    fun generate(request: QuoteRequest, disbursementDate: LocalDate): ScheduleResult {
        require(disbursementDate.year in 2000..2100) { "Disbursement date outside supported range" }
        val quote=quoteEngine.calculate(request)
        val count=quote.instalments
        val rate=BigDecimal(request.annualRatePercent).divide(BigDecimal("100"),16,RoundingMode.HALF_EVEN)
            .divide(if(request.frequency==PaymentFrequency.WEEKLY) BigDecimal("48") else BigDecimal("12"),16,RoundingMode.HALF_EVEN)
        var balance=request.principalPesewas
        var interestLeft=quote.interestPesewas
        val result=ArrayList<RepaymentInstalment>(count)
        for(index in 0 until count) {
            val last=index==count-1
            val interest=if(last) interestLeft else when(request.method) {
                LoanMethod.FLAT -> {
                    val regular=quote.interestPesewas/count
                    val remainder=quote.interestPesewas%count
                    regular + if(index<remainder) 1L else 0L
                }
                LoanMethod.REDUCING -> {
                    BigDecimal.valueOf(balance).multiply(rate)
                        .setScale(0,RoundingMode.HALF_EVEN).longValueExact().coerceAtMost(interestLeft)
                }
            }
            val proposed=if(last) balance else Math.subtractExact(quote.schedulePesewas[index],interest)
            require(proposed>=0) { "A financial product produced an invalid negative principal instalment" }
            val principalPaid=if(last)balance else proposed.coerceAtMost(balance)
            val paid=Math.addExact(principalPaid,interest)
            balance=Math.subtractExact(balance,principalPaid)
            interestLeft=Math.subtractExact(interestLeft,interest)
            val dueDate=if(request.frequency==PaymentFrequency.WEEKLY)disbursementDate.plusWeeks((index+1).toLong())
              else disbursementDate.plusMonths((index+1).toLong())
            result.add(RepaymentInstalment(index+1,dueDate,principalPaid,interest,paid,balance))
        }
        check(balance==0L && interestLeft==0L)
        check(result.fold(0L){s,x->Math.addExact(s,x.paymentPesewas)}==quote.repaymentPesewas)
        check(result.fold(0L){s,x->Math.addExact(s,x.principalPesewas)}==request.principalPesewas)
        check(result.fold(0L){s,x->Math.addExact(s,x.interestPesewas)}==quote.interestPesewas)
        return ScheduleResult(
            contractualMonthDefinition=if(request.frequency==PaymentFrequency.WEEKLY)"FOUR_WEEKLY_INSTALMENTS" else "CALENDAR_MONTHLY",
            disbursementDate=disbursementDate,firstDueDate=result.first().dueDate,lastDueDate=result.last().dueDate,
            instalments=result,principalPesewas=quote.principalPesewas,interestPesewas=quote.interestPesewas,
            totalRepaymentPesewas=quote.repaymentPesewas
        )
    }
}
