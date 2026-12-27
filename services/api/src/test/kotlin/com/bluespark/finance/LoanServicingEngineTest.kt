package com.bluespark.finance

import com.bluespark.domain.LedgerAccount
import com.bluespark.domain.LedgerClass
import java.math.BigDecimal
import java.time.LocalDate
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

class LoanServicingEngineTest {
    private val engine = LoanServicingEngine()
    private val quotes = LoanQuoteService()
    private val schedules = RepaymentScheduleEngine(quotes)
    private val disbursement = LocalDate.parse("2027-01-04")
    private val order = listOf(AllocationBucket.PENALTY, AllocationBucket.INTEREST, AllocationBucket.PRINCIPAL)

    private fun policy(
        settlement: EarlySettlementMethod = EarlySettlementMethod.CONTRACTUAL_REMAINING,
        bps: Int = 0,
        surplus: SurplusPolicy = SurplusPolicy.REJECT
    ) = ServicingPolicy("SRV-TEST-01", order, surplus, settlement, bps)

    private fun position(method: LoanMethod = LoanMethod.FLAT, penaltyOnFirst: Long = 0): LoanPosition {
        val request = QuoteRequest(1_000_000, "24", 3, PaymentFrequency.WEEKLY, method)
        val schedule = schedules.generate(request, disbursement)
        return engine.openPosition(schedule, if (penaltyOnFirst == 0L) emptyMap() else mapOf(1 to penaltyOnFirst))
    }

    @Test fun `partial payment takes penalty then interest then principal`() {
        val open = position(penaltyOnFirst = 1_000)
        val applied = engine.applyPayment(policy(), open, 6_000)
        assertEquals(1_000L, applied.appliedPenaltyPesewas)
        assertEquals(5_000L, applied.appliedInterestPesewas)
        assertEquals(0L, applied.appliedPrincipalPesewas)
        assertEquals(0L, applied.suspensePesewas)
        assertEquals(6_000L, applied.slices.sumOf { it.amountPesewas })
        assertEquals(0L, applied.position.instalments.first().unpaidInterestPesewas)
        assertEquals(open.unpaidPrincipalPesewas, applied.position.unpaidPrincipalPesewas)
    }

    @Test fun `one pesewa never crosses into the next bucket`() {
        val applied = engine.applyPayment(policy(), position(penaltyOnFirst = 1), 1)
        assertEquals(1L, applied.appliedPenaltyPesewas)
        assertEquals(0L, applied.appliedInterestPesewas)
        assertEquals(0L, applied.appliedPrincipalPesewas)
    }

    @Test fun `exact payoff clears every bucket and overpayment is rejected`() {
        val open = position(penaltyOnFirst = 250)
        val exact = engine.applyPayment(policy(), open, open.outstandingPesewas)
        assertEquals(0L, exact.position.outstandingPesewas)
        assertEquals(open.outstandingPesewas, exact.appliedPenaltyPesewas + exact.appliedInterestPesewas + exact.appliedPrincipalPesewas)
        assertFailsWith<IllegalArgumentException> { engine.applyPayment(policy(), open, open.outstandingPesewas + 1) }
    }

    @Test fun `surplus can be held without reducing principal`() {
        val open = position()
        val extra = 75L
        val applied = engine.applyPayment(policy(surplus = SurplusPolicy.HOLD_SUSPENSE), open, open.outstandingPesewas + extra)
        assertEquals(0L, applied.position.unpaidPrincipalPesewas)
        assertEquals(extra, applied.suspensePesewas)
        assertEquals(extra, applied.position.suspenseCreditPesewas)
        assertEquals(applied.amountPesewas, applied.appliedPenaltyPesewas + applied.appliedInterestPesewas + applied.appliedPrincipalPesewas + applied.suspensePesewas)
    }

    @Test fun `flat early settlement can rebate only unearned interest`() {
        val open = position()
        val asOf = disbursement.plusWeeks(2)
        val full = engine.quoteSettlement(policy(EarlySettlementMethod.REBATE_UNEARNED_INTEREST, 10_000), open, asOf)
        val earned = open.instalments.filter { !it.dueDate.isAfter(asOf) }.sumOf { it.unpaidInterestPesewas }
        val unearned = open.unpaidInterestPesewas - earned
        assertEquals(unearned, full.unearnedInterestPesewas)
        assertEquals(unearned, full.interestRebatePesewas)
        assertEquals(earned, full.interestDuePesewas)
        assertEquals(open.unpaidPrincipalPesewas + earned, full.payoffPesewas)
        val half = engine.quoteSettlement(policy(EarlySettlementMethod.REBATE_UNEARNED_INTEREST, 5_000), open, asOf)
        assertEquals(bpsHalfEven(unearned, 5_000), half.interestRebatePesewas)
        assertEquals(open.unpaidInterestPesewas - half.interestRebatePesewas, half.interestDuePesewas)
        assertEquals(half.unpaidPrincipalPesewas + half.interestDuePesewas + half.penaltyDuePesewas, half.payoffPesewas)
    }

    @Test fun `half-even rebate of one and a half pesewas rounds to the even pesewa`() {
        assertEquals(0, bpsHalfEven(1, 5_000))
        assertEquals(2, bpsHalfEven(3, 5_000))
    }

    @Test fun `reducing accrual on the disbursement date charges no interest`() {
        val open = position(LoanMethod.REDUCING)
        val quote = engine.quoteSettlement(
            policy(EarlySettlementMethod.REDUCING_ACCRUED, 10_000),
            open,
            disbursement,
            AccrualContext(BigDecimal("24"), PaymentFrequency.WEEKLY, disbursement)
        )
        assertEquals(0L, quote.interestDuePesewas)
        assertEquals(open.unpaidPrincipalPesewas, quote.payoffPesewas)
        assertTrue(quote.interestRebatePesewas == open.unpaidInterestPesewas)
    }

    @Test fun `contractual settlement keeps every unpaid pesewa`() {
        val open = position(penaltyOnFirst = 40)
        val quote = engine.quoteSettlement(policy(), open, disbursement.plusDays(3))
        assertEquals(0L, quote.interestRebatePesewas)
        assertEquals(open.outstandingPesewas, quote.payoffPesewas)
    }

    @Test fun `top-up refinance keeps cash identity`() {
        val open = position(penaltyOnFirst = 2_000)
        val settlement = engine.quoteSettlement(policy(), open, disbursement.plusWeeks(4))
        val result = engine.refinance(settlement, RefinanceTerms(
            topUpPrincipalPesewas = 200_000,
            capitalizeUnpaidInterest = false,
            capitalizeUnpaidPenalty = true,
            capitalizeProcessingFee = false,
            processingFeePesewas = 5_000,
            newCollateralPesewas = 10_000,
            collateralRefundPesewas = 0
        ))
        assertEquals(open.unpaidPrincipalPesewas + 200_000 + 2_000, result.newPrincipalPesewas)
        val uses = settlement.interestDuePesewas + 5_000 + 10_000
        assertEquals(0L, result.cashPayableByCustomerPesewas)
        assertEquals(200_000 - uses, result.netCashToCustomerPesewas)
        assertEquals(200_000 + result.cashPayableByCustomerPesewas, uses + result.netCashToCustomerPesewas)
    }

    @Test fun `portfolio at risk uses the whole principal of delinquent loans`() {
        val report = engine.portfolioAtRisk(listOf(
            PortfolioExposure("LN-CURRENT", 500_000, 0),
            PortfolioExposure("LN-WEEK", 300_000, 10),
            PortfolioExposure("LN-MONTH", 200_000, 45)
        ))
        val par30 = report.bands.single { it.name == "PAR30" }
        assertEquals(200_000L, par30.principalPesewas)
        assertEquals(1, par30.loanCount)
        assertEquals(2_000, par30.ratioBasisPoints)
        val par1 = report.bands.single { it.name == "PAR1" }
        assertEquals(500_000L, par1.principalPesewas)
        assertEquals(5_000, par1.ratioBasisPoints)
        assertEquals(1_000_000L, report.outstandingPrincipalPesewas)
    }

    @Test fun `collection settlement disbursement and write-off journals balance`() {
        val branch = UUID.randomUUID()
        val accounts = accounts(branch)
        val open = position(penaltyOnFirst = 1_000)
        val payment = engine.applyPayment(policy(surplus = SurplusPolicy.HOLD_SUSPENSE), open, 10_000)
        val collection = engine.collectionJournal(accounts, branch, UUID.randomUUID(), "RCPT-100001", disbursement, payment)
        assertEquals(collection.totalDebitPesewas, collection.totalCreditPesewas)
        assertEquals(10_000L, collection.totalDebitPesewas)
        val settlement = engine.quoteSettlement(policy(), open, disbursement.plusWeeks(1))
        val settled = engine.settlementJournal(accounts, branch, UUID.randomUUID(), "SETTLE-1001", settlement)
        assertEquals(settlement.payoffPesewas, settled.totalDebitPesewas)
        val disbursed = engine.disbursementJournal(
            accounts, branch, UUID.randomUUID(), "DSB-100001", disbursement,
            newPrincipalPesewas = 1_000_000, netCashPesewas = 840_000, processingFeePesewas = 20_000,
            newCollateralPesewas = 50_000, priorPrincipalSettledPesewas = 120_000, collateralRefundPesewas = 30_000
        )
        assertEquals(1_030_000L, disbursed.totalDebitPesewas)
        assertEquals(disbursed.totalDebitPesewas, disbursed.totalCreditPesewas)
        val writeOff = engine.writeOffJournal(
            accounts, branch, UUID.randomUUID(), "WO-100001", disbursement,
            outstandingPrincipalPesewas = 80_000, amountPesewas = 80_000,
            requestedBy = UUID.randomUUID(), approvedBy = UUID.randomUUID(),
            reason = "Board-approved residual principal write-off"
        )
        assertEquals(80_000L, writeOff.totalDebitPesewas)
        assertFailsWith<IllegalArgumentException> {
            engine.writeOffJournal(
                accounts, branch, UUID.randomUUID(), "WO-100002", disbursement,
                80_000, 80_000, UUID.fromString("00000000-0000-0000-0000-000000000001"),
                UUID.fromString("00000000-0000-0000-0000-000000000001"),
                "Same officer cannot approve"
            )
        }
        assertFailsWith<IllegalArgumentException> {
            engine.disbursementJournal(
                accounts, branch, UUID.randomUUID(), "DSB-999999", disbursement,
                1_000_000, 1, 0, 0, 0, 0
            )
        }
    }

    @Test fun `allocation order and unknown penalties are rejected`() {
        assertFailsWith<IllegalArgumentException> {
            ServicingPolicy("SRV-TEST-01", listOf(AllocationBucket.INTEREST, AllocationBucket.INTEREST, AllocationBucket.PRINCIPAL),
                SurplusPolicy.REJECT, EarlySettlementMethod.CONTRACTUAL_REMAINING, 0)
        }
        assertFailsWith<IllegalArgumentException> {
            engine.openPosition(schedules.generate(QuoteRequest(100_000, "10", 1, PaymentFrequency.MONTHLY, LoanMethod.FLAT), disbursement), mapOf(9 to 1))
        }
    }

    private fun accounts(branch: UUID): ServicingAccounts {
        fun account(code: String, kind: LedgerClass) = LedgerAccount(UUID.randomUUID(), branch, code, kind)
        return ServicingAccounts(
            account("CASH", LedgerClass.ASSET),
            account("LOAN", LedgerClass.ASSET),
            account("INTEREST", LedgerClass.INCOME),
            account("PENALTY", LedgerClass.INCOME),
            account("FEE", LedgerClass.INCOME),
            account("COLLATERAL", LedgerClass.LIABILITY),
            account("SUSPENSE", LedgerClass.LIABILITY),
            account("WRITEOFF", LedgerClass.EXPENSE),
            account("PRIOR", LedgerClass.ASSET)
        )
    }

    private fun bpsHalfEven(amount: Long, bps: Int) =
        BigDecimal.valueOf(amount).multiply(BigDecimal.valueOf(bps.toLong()))
            .divide(BigDecimal("10000"), 0, java.math.RoundingMode.HALF_EVEN).longValueExact()
}
