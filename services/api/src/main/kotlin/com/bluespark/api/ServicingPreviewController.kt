package com.bluespark.api

import com.bluespark.domain.LedgerAccount
import com.bluespark.domain.LedgerClass
import com.bluespark.finance.AccrualContext
import com.bluespark.finance.AllocationBucket
import com.bluespark.finance.EarlySettlementMethod
import com.bluespark.finance.LoanQuoteService
import com.bluespark.finance.LoanServicingEngine
import com.bluespark.finance.PaymentFrequency
import com.bluespark.finance.PortfolioExposure
import com.bluespark.finance.QuoteRequest
import com.bluespark.finance.RefinanceTerms
import com.bluespark.finance.RepaymentScheduleEngine
import com.bluespark.finance.ServicingAccounts
import com.bluespark.finance.ServicingPolicy
import com.bluespark.finance.SurplusPolicy
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import java.math.BigDecimal
import java.time.LocalDate
import java.util.UUID

data class PenaltyOnInstalment(val instalment: Int, val penaltyPesewas: Long)
data class PortfolioLine(val loanReference: String, val outstandingPrincipalPesewas: Long, val daysPastDue: Int)
data class RefinanceInput(
    val topUpPrincipalPesewas: Long = 0,
    val capitalizeUnpaidInterest: Boolean = false,
    val capitalizeUnpaidPenalty: Boolean = false,
    val capitalizeProcessingFee: Boolean = false,
    val processingFeePesewas: Long = 0,
    val newCollateralPesewas: Long = 0,
    val collateralRefundPesewas: Long = 0
)
data class ServicingPreviewRequest(
    val quote: QuoteRequest,
    val disbursementDate: LocalDate,
    val asOf: LocalDate,
    val policyVersion: String,
    val allocationOrder: List<AllocationBucket>,
    val surplus: SurplusPolicy,
    val earlySettlement: EarlySettlementMethod,
    val unearnedInterestRebateBps: Int,
    val penalties: List<PenaltyOnInstalment> = emptyList(),
    val paymentPesewas: Long? = null,
    val refinance: RefinanceInput? = null,
    val portfolio: List<PortfolioLine> = emptyList()
)

/**
 * Illustrative servicing mathematics only. This controller does not read or write
 * a loan, a customer, or a ledger.
 */
@RestController
@RequestMapping("/api")
class ServicingPreviewController {
    private val servicing = LoanServicingEngine()
    private val schedules = RepaymentScheduleEngine(LoanQuoteService())

    @PostMapping("/servicing-preview")
    fun preview(@RequestBody input: ServicingPreviewRequest): Map<String, Any?> {
        require(input.penalties.size <= 500 && input.portfolio.size <= 5_000)
        require(input.paymentPesewas == null || input.paymentPesewas in 1..10_000_000_000L)
        val policy = ServicingPolicy(
            input.policyVersion, input.allocationOrder, input.surplus,
            input.earlySettlement, input.unearnedInterestRebateBps
        )
        val schedule = schedules.generate(input.quote, input.disbursementDate)
        val penalties = input.penalties.associate { it.instalment to it.penaltyPesewas }
        val position = servicing.openPosition(schedule, penalties)
        val accrual = if (policy.earlySettlement == EarlySettlementMethod.REDUCING_ACCRUED) {
            AccrualContext(BigDecimal(input.quote.annualRatePercent), input.quote.frequency, input.disbursementDate)
        } else null
        val settlement = servicing.quoteSettlement(policy, position, input.asOf, accrual)
        val payment = input.paymentPesewas?.let { servicing.applyPayment(policy, position, it) }
        val refinance = input.refinance?.let {
            servicing.refinance(settlement, RefinanceTerms(
                it.topUpPrincipalPesewas, it.capitalizeUnpaidInterest, it.capitalizeUnpaidPenalty,
                it.capitalizeProcessingFee, it.processingFeePesewas, it.newCollateralPesewas, it.collateralRefundPesewas
            ))
        }
        val par = if (input.portfolio.isEmpty()) null else servicing.portfolioAtRisk(input.portfolio.map {
            PortfolioExposure(it.loanReference, it.outstandingPrincipalPesewas, it.daysPastDue)
        })
        val branch = UUID.randomUUID()
        val accounts = illustrativeAccounts(branch)
        val settlementJournal = if (settlement.payoffPesewas > 0) {
            servicing.settlementJournal(accounts, branch, UUID.randomUUID(), "SETTLE-PREVIEW", settlement)
        } else null
        return mapOf(
            "illustrativeOnly" to true,
            "warning" to "Preview calculation. No loan, receipt, journal or customer balance was saved.",
            "policyVersion" to policy.version,
            "outstanding" to mapOf(
                "penaltyPesewas" to position.unpaidPenaltyPesewas,
                "interestPesewas" to position.unpaidInterestPesewas,
                "principalPesewas" to position.unpaidPrincipalPesewas,
                "totalPesewas" to position.outstandingPesewas
            ),
            "settlement" to settlement,
            "payment" to payment,
            "refinance" to refinance,
            "portfolioAtRisk" to par,
            "settlementJournalBalanced" to (settlementJournal?.let { it.totalDebitPesewas == it.totalCreditPesewas } ?: true)
        )
    }

    private fun illustrativeAccounts(branch: UUID): ServicingAccounts {
        fun account(code: String, ledgerClass: LedgerClass) = LedgerAccount(UUID.randomUUID(), branch, code, ledgerClass)
        return ServicingAccounts(
            cash = account("ILLUSTRATIVE_CASH", LedgerClass.ASSET),
            loanPrincipal = account("ILLUSTRATIVE_LOAN", LedgerClass.ASSET),
            interestIncome = account("ILLUSTRATIVE_INTEREST", LedgerClass.INCOME),
            penaltyIncome = account("ILLUSTRATIVE_PENALTY", LedgerClass.INCOME),
            feeIncome = account("ILLUSTRATIVE_FEE", LedgerClass.INCOME),
            collateralLiability = account("ILLUSTRATIVE_COLLATERAL", LedgerClass.LIABILITY),
            suspense = account("ILLUSTRATIVE_SUSPENSE", LedgerClass.LIABILITY),
            writeOffExpense = account("ILLUSTRATIVE_WRITE_OFF", LedgerClass.EXPENSE),
            priorLoanPrincipal = account("ILLUSTRATIVE_PRIOR_LOAN", LedgerClass.ASSET)
        )
    }
}
