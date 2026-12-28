package com.bluespark.finance

import java.math.BigDecimal
import java.math.RoundingMode

/** All input/output monetary amounts are integral Ghana cedi minor units (pesewas). */
enum class LoanMethod { FLAT, REDUCING }
enum class PaymentFrequency { WEEKLY, MONTHLY }
enum class RateBasis { ANNUAL, FOR_THE_TERM }

data class QuoteRequest(
    val principalPesewas: Long,
    val annualRatePercent: String,
    val termMonths: Int,
    val frequency: PaymentFrequency,
    val method: LoanMethod,
    val processingFeePesewas: Long = 0,
    val newCollateralPesewas: Long = 0,
    val oldBalancePesewas: Long = 0,
    val oldCollateralRefundPesewas: Long = 0,
    val rateBasis: RateBasis = RateBasis.ANNUAL
)

data class QuoteResponse(
    val principalPesewas: Long,
    val interestPesewas: Long,
    val repaymentPesewas: Long,
    val netCashPesewas: Long,
    val instalments: Int,
    val schedulePesewas: List<Long>,
    val method: LoanMethod,
    val illustrative: Boolean = true,
    val warning: String = "Draft quote only; not a regulated APR disclosure or an approved loan."
)

/** Pure calculation. May not approve a loan, post a payment, or modify a customer balance. */
class LoanQuoteService {
    fun periodRate(request: QuoteRequest): BigDecimal {
        require(request.method != LoanMethod.REDUCING || request.rateBasis != RateBasis.FOR_THE_TERM) { "Reducing balance requires an annual rate until term-rate policy is confirmed" }
        val periods = if (request.frequency == PaymentFrequency.WEEKLY) request.termMonths * 4 else request.termMonths
        val divisor = if (request.rateBasis == RateBasis.FOR_THE_TERM) BigDecimal.valueOf(periods.toLong())
            else if (request.frequency == PaymentFrequency.WEEKLY) BigDecimal("48") else BigDecimal("12")
        return BigDecimal(request.annualRatePercent).divide(BigDecimal("100"), 16, RoundingMode.HALF_EVEN)
            .divide(divisor, 16, RoundingMode.HALF_EVEN)
    }
    private val oneHundred = BigDecimal("100")
    private val twelve = BigDecimal("12")
    private val maxPrincipal = 10_000_000_000L

    fun calculate(request: QuoteRequest): QuoteResponse {
        require(request.principalPesewas in 1..maxPrincipal) { "Principal is outside allowed prototype range" }
        require(request.termMonths in 1..60) { "Term must be between 1 and 60 months" }
        val values = listOf(request.processingFeePesewas, request.newCollateralPesewas,
            request.oldBalancePesewas, request.oldCollateralRefundPesewas)
        require(values.all { it in 0..maxPrincipal }) { "Invalid fee, collateral or old loan amount" }
        val rate = try { BigDecimal(request.annualRatePercent) } catch (_: NumberFormatException) {
            throw IllegalArgumentException("Invalid annual interest rate")
        }
        require(rate >= BigDecimal.ZERO && rate <= oneHundred) { "Annual rate outside 0–100% prototype range" }
        val count = if (request.frequency == PaymentFrequency.WEEKLY) request.termMonths * 4 else request.termMonths
        val periodRate = periodRate(request)
        val principal = BigDecimal.valueOf(request.principalPesewas)
        val interest = when(request.method) {
            LoanMethod.FLAT -> if (request.rateBasis == RateBasis.FOR_THE_TERM) principal.multiply(rate).divide(oneHundred, 0, RoundingMode.HALF_EVEN).longValueExact()
                else principal.multiply(rate).multiply(BigDecimal.valueOf(request.termMonths.toLong())).divide(BigDecimal("1200"), 0, RoundingMode.HALF_EVEN).longValueExact()
            LoanMethod.REDUCING -> {
                if (periodRate.signum() == 0) 0L else {
                    val growth = BigDecimal.ONE.add(periodRate).pow(count)
                    val payment = principal.multiply(periodRate).multiply(growth)
                        .divide(growth.subtract(BigDecimal.ONE), 12, RoundingMode.HALF_EVEN)
                    val total = payment.multiply(BigDecimal.valueOf(count.toLong())).setScale(0, RoundingMode.HALF_EVEN)
                    total.subtract(principal).longValueExact()
                }
            }
        }
        val repayment = Math.addExact(request.principalPesewas, interest)
        val netCash = Math.addExact(
            Math.subtractExact(Math.subtractExact(Math.subtractExact(request.principalPesewas,
                request.processingFeePesewas), request.newCollateralPesewas), request.oldBalancePesewas),
            request.oldCollateralRefundPesewas
        )
        require(netCash >= 0) { "Net cash cannot be negative" }
        require(request.oldCollateralRefundPesewas <= request.oldBalancePesewas + request.principalPesewas) {
            "Collateral refund exceeds prototype safety threshold"
        }
        val base = repayment / count
        val remainder = (repayment % count).toInt()
        val schedule = List(count) { index -> base + if (index < remainder) 1L else 0L }
        check(schedule.sum() == repayment) { "Repayment schedule is not balanced" }
        return QuoteResponse(request.principalPesewas, interest, repayment, netCash, count, schedule, request.method)
    }
}
