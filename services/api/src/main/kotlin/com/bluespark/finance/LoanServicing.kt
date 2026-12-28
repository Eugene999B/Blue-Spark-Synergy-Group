package com.bluespark.finance

import com.bluespark.domain.BalancedJournal
import com.bluespark.domain.JournalLine
import com.bluespark.domain.JournalValidator
import com.bluespark.domain.LedgerAccount
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import java.util.UUID

/**
 * Pure loan servicing. Nothing here opens a database transaction, moves money,
 * or applies a company-approved rate. Every policy value is supplied by the caller.
 * Amounts are integer pesewas. Rounding is HALF_EVEN.
 */
enum class AllocationBucket { PENALTY, INTEREST, PRINCIPAL }
enum class SurplusPolicy { REJECT, HOLD_SUSPENSE }
enum class EarlySettlementMethod { CONTRACTUAL_REMAINING, REBATE_UNEARNED_INTEREST, REDUCING_ACCRUED }

data class ServicingPolicy(
    val version: String,
    val allocationOrder: List<AllocationBucket>,
    val surplus: SurplusPolicy,
    val earlySettlement: EarlySettlementMethod,
    val unearnedInterestRebateBps: Int
) {
    init {
        require(version.matches(Regex("[A-Za-z0-9._-]{3,60}"))) { "Servicing policy version is required" }
        require(allocationOrder.size == 3 && allocationOrder.toSet().size == 3) {
            "Allocation order must list penalty, interest and principal exactly once"
        }
        require(unearnedInterestRebateBps in 0..10_000) { "Rebate basis points must be 0–10000" }
        when (earlySettlement) {
            EarlySettlementMethod.CONTRACTUAL_REMAINING ->
                require(unearnedInterestRebateBps == 0) { "Contractual settlement cannot hide a rebate" }
            EarlySettlementMethod.REDUCING_ACCRUED ->
                require(unearnedInterestRebateBps == 10_000) { "Reducing accrual waives unearned scheduled interest in full" }
            EarlySettlementMethod.REBATE_UNEARNED_INTEREST -> Unit
        }
    }
}

data class InstalmentPosition(
    val number: Int,
    val dueDate: LocalDate,
    val unpaidPenaltyPesewas: Long,
    val unpaidInterestPesewas: Long,
    val unpaidPrincipalPesewas: Long
) {
    init {
        require(number > 0)
        require(unpaidPenaltyPesewas >= 0 && unpaidInterestPesewas >= 0 && unpaidPrincipalPesewas >= 0)
    }
    val unpaidContractualPesewas: Long get() = Math.addExact(unpaidInterestPesewas, unpaidPrincipalPesewas)
    val unpaidTotalPesewas: Long get() = Math.addExact(unpaidPenaltyPesewas, unpaidContractualPesewas)
}

data class LoanPosition(
    val instalments: List<InstalmentPosition>,
    val suspenseCreditPesewas: Long = 0
) {
    init {
        require(instalments.isNotEmpty() && instalments.size <= 500)
        require(instalments.map { it.number }.distinct().size == instalments.size)
        require(suspenseCreditPesewas >= 0)
    }
    val unpaidPenaltyPesewas: Long get() = instalments.fold(0L) { s, i -> Math.addExact(s, i.unpaidPenaltyPesewas) }
    val unpaidInterestPesewas: Long get() = instalments.fold(0L) { s, i -> Math.addExact(s, i.unpaidInterestPesewas) }
    val unpaidPrincipalPesewas: Long get() = instalments.fold(0L) { s, i -> Math.addExact(s, i.unpaidPrincipalPesewas) }
    val outstandingPesewas: Long get() = Math.addExact(unpaidPenaltyPesewas, Math.addExact(unpaidInterestPesewas, unpaidPrincipalPesewas))
}

data class AllocationSlice(
    val instalmentNumber: Int,
    val bucket: AllocationBucket,
    val amountPesewas: Long
)

data class PaymentApplication(
    val amountPesewas: Long,
    val appliedPenaltyPesewas: Long,
    val appliedInterestPesewas: Long,
    val appliedPrincipalPesewas: Long,
    val suspensePesewas: Long,
    val slices: List<AllocationSlice>,
    val position: LoanPosition
)

data class SettlementQuote(
    val asOf: LocalDate,
    val method: EarlySettlementMethod,
    val unpaidPrincipalPesewas: Long,
    val contractualUnpaidInterestPesewas: Long,
    val unearnedInterestPesewas: Long,
    val interestRebatePesewas: Long,
    val interestDuePesewas: Long,
    val penaltyDuePesewas: Long,
    val payoffPesewas: Long
)

data class AccrualContext(
    val annualRatePercent: BigDecimal,
    val frequency: PaymentFrequency,
    val disbursementDate: LocalDate
) {
    init {
        require(annualRatePercent >= BigDecimal.ZERO && annualRatePercent <= BigDecimal("100"))
        require(disbursementDate.year in 2000..2100)
    }
}

data class RefinanceTerms(
    val topUpPrincipalPesewas: Long,
    val capitalizeUnpaidInterest: Boolean,
    val capitalizeUnpaidPenalty: Boolean,
    val capitalizeProcessingFee: Boolean,
    val processingFeePesewas: Long,
    val newCollateralPesewas: Long,
    val collateralRefundPesewas: Long
) {
    init {
        require(listOf(topUpPrincipalPesewas, processingFeePesewas, newCollateralPesewas, collateralRefundPesewas).all { it >= 0 })
    }
}

data class RefinanceResult(
    val settledPrincipalPesewas: Long,
    val interestChargedPesewas: Long,
    val penaltyChargedPesewas: Long,
    val interestCapitalizedPesewas: Long,
    val penaltyCapitalizedPesewas: Long,
    val feeCapitalizedPesewas: Long,
    val cashPayableByCustomerPesewas: Long,
    val netCashToCustomerPesewas: Long,
    val newPrincipalPesewas: Long
)

data class PortfolioExposure(
    val loanReference: String,
    val outstandingPrincipalPesewas: Long,
    val daysPastDue: Int
) {
    init {
        require(loanReference.matches(Regex("[A-Za-z0-9][A-Za-z0-9/_-]{2,40}")))
        require(outstandingPrincipalPesewas >= 0)
        require(daysPastDue in 0..50_000)
    }
}

data class ParBand(
    val name: String,
    val minimumDaysPastDue: Int,
    val loanCount: Int,
    val principalPesewas: Long,
    val ratioBasisPoints: Int
)

data class ParReport(
    val loanCount: Int,
    val outstandingPrincipalPesewas: Long,
    val bands: List<ParBand>,
    val bandDefinition: String = "CUMULATIVE_THRESHOLDS_DO_NOT_SUM"
)

data class ServicingAccounts(
    val cash: LedgerAccount,
    val loanPrincipal: LedgerAccount,
    val interestIncome: LedgerAccount,
    val penaltyIncome: LedgerAccount,
    val feeIncome: LedgerAccount,
    val collateralLiability: LedgerAccount,
    val suspense: LedgerAccount,
    val writeOffExpense: LedgerAccount,
    val priorLoanPrincipal: LedgerAccount? = null
)

class LoanServicingEngine(private val journals: JournalValidator = JournalValidator()) {
    fun openPosition(schedule: ScheduleResult, penaltyByInstalment: Map<Int, Long> = emptyMap()): LoanPosition {
        require(penaltyByInstalment.keys.all { key -> schedule.instalments.any { it.number == key } }) {
            "Penalty references an instalment that is not on the schedule"
        }
        require(penaltyByInstalment.values.all { it >= 0 })
        return LoanPosition(schedule.instalments.map { row ->
            InstalmentPosition(
                number = row.number,
                dueDate = row.dueDate,
                unpaidPenaltyPesewas = penaltyByInstalment[row.number] ?: 0L,
                unpaidInterestPesewas = row.interestPesewas,
                unpaidPrincipalPesewas = row.principalPesewas
            )
        })
    }

    /**
     * Horizontal allocation: oldest instalment first, then the configured bucket order.
     * Future instalments may be prepaid. Suspense credit is not principal.
     */
    fun applyPayment(policy: ServicingPolicy, position: LoanPosition, amountPesewas: Long): PaymentApplication {
        require(amountPesewas > 0) { "Payment must be positive" }
        val outstanding = position.outstandingPesewas
        val surplus = Math.subtractExact(amountPesewas, outstanding)
        if (surplus > 0 && policy.surplus == SurplusPolicy.REJECT) {
            throw IllegalArgumentException("Payment exceeds the outstanding obligation")
        }
        var remaining = if (surplus > 0) outstanding else amountPesewas
        val slices = ArrayList<AllocationSlice>()
        val updated = position.instalments.map { instalment ->
            var penalty = instalment.unpaidPenaltyPesewas
            var interest = instalment.unpaidInterestPesewas
            var principal = instalment.unpaidPrincipalPesewas
            for (bucket in policy.allocationOrder) {
                if (remaining == 0L) break
                val open = when (bucket) {
                    AllocationBucket.PENALTY -> penalty
                    AllocationBucket.INTEREST -> interest
                    AllocationBucket.PRINCIPAL -> principal
                }
                if (open == 0L) continue
                val take = minOf(remaining, open)
                when (bucket) {
                    AllocationBucket.PENALTY -> penalty -= take
                    AllocationBucket.INTEREST -> interest -= take
                    AllocationBucket.PRINCIPAL -> principal -= take
                }
                remaining -= take
                slices += AllocationSlice(instalment.number, bucket, take)
            }
            instalment.copy(
                unpaidPenaltyPesewas = penalty,
                unpaidInterestPesewas = interest,
                unpaidPrincipalPesewas = principal
            )
        }
        check(remaining == 0L)
        val appliedPenalty = slices.filter { it.bucket == AllocationBucket.PENALTY }.fold(0L) { s, x -> Math.addExact(s, x.amountPesewas) }
        val appliedInterest = slices.filter { it.bucket == AllocationBucket.INTEREST }.fold(0L) { s, x -> Math.addExact(s, x.amountPesewas) }
        val appliedPrincipal = slices.filter { it.bucket == AllocationBucket.PRINCIPAL }.fold(0L) { s, x -> Math.addExact(s, x.amountPesewas) }
        val held = if (surplus > 0) surplus else 0L
        check(Math.addExact(Math.addExact(appliedPenalty, appliedInterest), Math.addExact(appliedPrincipal, held)) == amountPesewas)
        val after = LoanPosition(updated, Math.addExact(position.suspenseCreditPesewas, held))
        check(after.unpaidPenaltyPesewas == position.unpaidPenaltyPesewas - appliedPenalty)
        check(after.unpaidInterestPesewas == position.unpaidInterestPesewas - appliedInterest)
        check(after.unpaidPrincipalPesewas == position.unpaidPrincipalPesewas - appliedPrincipal)
        return PaymentApplication(amountPesewas, appliedPenalty, appliedInterest, appliedPrincipal, held, slices, after)
    }

    fun quoteSettlement(
        policy: ServicingPolicy,
        position: LoanPosition,
        asOf: LocalDate,
        accrual: AccrualContext? = null
    ): SettlementQuote {
        require(asOf.year in 2000..2100)
        val principal = position.unpaidPrincipalPesewas
        val interest = position.unpaidInterestPesewas
        val penalty = position.unpaidPenaltyPesewas
        val unearned = when (policy.earlySettlement) {
            EarlySettlementMethod.CONTRACTUAL_REMAINING -> 0L
            EarlySettlementMethod.REBATE_UNEARNED_INTEREST ->
                position.instalments.filter { it.dueDate > asOf }
                    .fold(0L) { s, i -> Math.addExact(s, i.unpaidInterestPesewas) }
            EarlySettlementMethod.REDUCING_ACCRUED -> {
                val context = accrual ?: throw IllegalArgumentException("Reducing settlement requires an accrual context")
                require(!context.disbursementDate.isAfter(asOf)) { "Settlement cannot precede disbursement" }
                val earnedFloor = reducingInterestDue(position, asOf, context)
                Math.subtractExact(interest, earnedFloor)
            }
        }
        val rebate = bpsOf(unearned, policy.unearnedInterestRebateBps)
        val interestDue = Math.subtractExact(interest, rebate)
        val payoff = Math.addExact(principal, Math.addExact(interestDue, penalty))
        return SettlementQuote(asOf, policy.earlySettlement, principal, interest, unearned, rebate, interestDue, penalty, payoff)
    }

    fun refinance(settlement: SettlementQuote, terms: RefinanceTerms): RefinanceResult {
        val interestCapitalized = if (terms.capitalizeUnpaidInterest) settlement.interestDuePesewas else 0L
        val penaltyCapitalized = if (terms.capitalizeUnpaidPenalty) settlement.penaltyDuePesewas else 0L
        val feeCapitalized = if (terms.capitalizeProcessingFee) terms.processingFeePesewas else 0L
        val newPrincipal = listOf(
            settlement.unpaidPrincipalPesewas, terms.topUpPrincipalPesewas,
            interestCapitalized, penaltyCapitalized, feeCapitalized
        ).fold(0L, Math::addExact)
        val cashUses = listOf(
            if (terms.capitalizeUnpaidInterest) 0L else settlement.interestDuePesewas,
            if (terms.capitalizeUnpaidPenalty) 0L else settlement.penaltyDuePesewas,
            if (terms.capitalizeProcessingFee) 0L else terms.processingFeePesewas,
            terms.newCollateralPesewas
        ).fold(0L, Math::addExact)
        val cashSources = Math.addExact(terms.topUpPrincipalPesewas, terms.collateralRefundPesewas)
        val payable = if (cashUses > cashSources) Math.subtractExact(cashUses, cashSources) else 0L
        val net = if (cashSources > cashUses) Math.subtractExact(cashSources, cashUses) else 0L
        check(Math.addExact(cashSources, payable) == Math.addExact(cashUses, net))
        check(payable == 0L || net == 0L)
        return RefinanceResult(
            settledPrincipalPesewas = settlement.unpaidPrincipalPesewas,
            interestChargedPesewas = settlement.interestDuePesewas,
            penaltyChargedPesewas = settlement.penaltyDuePesewas,
            interestCapitalizedPesewas = interestCapitalized,
            penaltyCapitalizedPesewas = penaltyCapitalized,
            feeCapitalizedPesewas = feeCapitalized,
            cashPayableByCustomerPesewas = payable,
            netCashToCustomerPesewas = net,
            newPrincipalPesewas = newPrincipal
        )
    }

    /**
     * Portfolio-at-risk uses the full outstanding principal of each loan whose
     * days-past-due meet the threshold. It is not the sum of overdue instalments only.
     */
    fun portfolioAtRisk(loans: List<PortfolioExposure>): ParReport {
        require(loans.size <= 5_000)
        require(loans.map { it.loanReference }.distinct().size == loans.size) { "Duplicate loan reference" }
        val total = loans.fold(0L) { s, loan -> Math.addExact(s, loan.outstandingPrincipalPesewas) }
        val bands = listOf(
            "CURRENT" to 0,
            "PAR1" to 1,
            "PAR7" to 7,
            "PAR30" to 30,
            "PAR60" to 60,
            "PAR90" to 90
        ).map { (name, minimum) ->
            val matched = if (name == "CURRENT") loans.filter { it.daysPastDue == 0 }
            else loans.filter { it.daysPastDue >= minimum }
            val principal = matched.fold(0L) { s, loan -> Math.addExact(s, loan.outstandingPrincipalPesewas) }
            ParBand(name, minimum, matched.size, principal, ratioBps(principal, total))
        }
        return ParReport(loans.size, total, bands)
    }

    fun collectionJournal(
        accounts: ServicingAccounts,
        branchId: UUID,
        operationId: UUID,
        sourceReference: String,
        businessDate: LocalDate,
        application: PaymentApplication
    ): BalancedJournal {
        val lines = mutableListOf(JournalLine(accounts.cash, debitPesewas = application.amountPesewas))
        if (application.appliedPrincipalPesewas > 0) lines += JournalLine(accounts.loanPrincipal, creditPesewas = application.appliedPrincipalPesewas)
        if (application.appliedInterestPesewas > 0) lines += JournalLine(accounts.interestIncome, creditPesewas = application.appliedInterestPesewas)
        if (application.appliedPenaltyPesewas > 0) lines += JournalLine(accounts.penaltyIncome, creditPesewas = application.appliedPenaltyPesewas)
        if (application.suspensePesewas > 0) lines += JournalLine(accounts.suspense, creditPesewas = application.suspensePesewas)
        return journals.create(branchId, operationId, sourceReference, businessDate, lines)
    }

    fun settlementJournal(
        accounts: ServicingAccounts,
        branchId: UUID,
        operationId: UUID,
        sourceReference: String,
        quote: SettlementQuote
    ): BalancedJournal {
        require(quote.payoffPesewas > 0) { "Nothing to settle" }
        val lines = mutableListOf(JournalLine(accounts.cash, debitPesewas = quote.payoffPesewas))
        if (quote.unpaidPrincipalPesewas > 0) lines += JournalLine(accounts.loanPrincipal, creditPesewas = quote.unpaidPrincipalPesewas)
        if (quote.interestDuePesewas > 0) lines += JournalLine(accounts.interestIncome, creditPesewas = quote.interestDuePesewas)
        if (quote.penaltyDuePesewas > 0) lines += JournalLine(accounts.penaltyIncome, creditPesewas = quote.penaltyDuePesewas)
        return journals.create(branchId, operationId, sourceReference, quote.asOf, lines)
    }

    /**
     * Cash-basis disbursement identity:
     * new principal + collateral refund = net cash + fee + new collateral + prior principal settled.
     */
    fun disbursementJournal(
        accounts: ServicingAccounts,
        branchId: UUID,
        operationId: UUID,
        sourceReference: String,
        businessDate: LocalDate,
        newPrincipalPesewas: Long,
        netCashPesewas: Long,
        processingFeePesewas: Long,
        newCollateralPesewas: Long,
        priorPrincipalSettledPesewas: Long = 0,
        collateralRefundPesewas: Long = 0
    ): BalancedJournal {
        require(newPrincipalPesewas > 0)
        require(listOf(netCashPesewas, processingFeePesewas, newCollateralPesewas, priorPrincipalSettledPesewas, collateralRefundPesewas).all { it >= 0 })
        val left = Math.addExact(newPrincipalPesewas, collateralRefundPesewas)
        val right = listOf(netCashPesewas, processingFeePesewas, newCollateralPesewas, priorPrincipalSettledPesewas).fold(0L, Math::addExact)
        require(left == right) { "Disbursement journal identity failed" }
        val prior = accounts.priorLoanPrincipal
        if (priorPrincipalSettledPesewas > 0) {
            require(prior != null && prior.id != accounts.loanPrincipal.id) { "Prior loan principal account is required" }
        }
        val posted = mutableListOf<JournalLine>()
        posted += JournalLine(accounts.loanPrincipal, debitPesewas = newPrincipalPesewas)
        if (collateralRefundPesewas > 0) posted += JournalLine(accounts.collateralLiability, debitPesewas = collateralRefundPesewas)
        if (netCashPesewas > 0) posted += JournalLine(accounts.cash, creditPesewas = netCashPesewas)
        if (processingFeePesewas > 0) posted += JournalLine(accounts.feeIncome, creditPesewas = processingFeePesewas)
        if (newCollateralPesewas > 0) posted += JournalLine(accounts.collateralLiability, creditPesewas = newCollateralPesewas)
        if (priorPrincipalSettledPesewas > 0) posted += JournalLine(prior!!, creditPesewas = priorPrincipalSettledPesewas)
        return journals.create(branchId, operationId, sourceReference, businessDate, posted)
    }

    fun writeOffJournal(
        accounts: ServicingAccounts,
        branchId: UUID,
        operationId: UUID,
        sourceReference: String,
        businessDate: LocalDate,
        outstandingPrincipalPesewas: Long,
        amountPesewas: Long,
        requestedBy: UUID,
        approvedBy: UUID,
        reason: String
    ): BalancedJournal {
        require(requestedBy != approvedBy) { "Write-off requires a second approver" }
        require(amountPesewas in 1..outstandingPrincipalPesewas) { "Write-off exceeds outstanding principal" }
        require(reason.trim().length in 8..500) { "Write-off reason must be 8–500 characters" }
        return journals.create(branchId, operationId, sourceReference, businessDate, listOf(
            JournalLine(accounts.writeOffExpense, debitPesewas = amountPesewas),
            JournalLine(accounts.loanPrincipal, creditPesewas = amountPesewas)
        ))
    }

    private fun reducingInterestDue(position: LoanPosition, asOf: LocalDate, accrual: AccrualContext): Long {
        val pastInterest = position.instalments.filter { !it.dueDate.isAfter(asOf) }
            .fold(0L) { s, i -> Math.addExact(s, i.unpaidInterestPesewas) }
        val future = position.instalments.filter { it.dueDate.isAfter(asOf) }
        if (future.isEmpty()) return position.unpaidInterestPesewas
        val periodStart = position.instalments.filter { !it.dueDate.isAfter(asOf) }.maxOfOrNull { it.dueDate }
            ?: accrual.disbursementDate
        val periodEnd = future.minOf { it.dueDate }
        val periodLength = ChronoUnit.DAYS.between(periodStart, periodEnd)
        require(periodLength > 0) { "Accrual period is empty" }
        val elapsed = ChronoUnit.DAYS.between(periodStart, asOf).coerceIn(0, periodLength)
        val divisor = if (accrual.frequency == PaymentFrequency.WEEKLY) BigDecimal("48") else BigDecimal("12")
        val periodRate = accrual.annualRatePercent.divide(BigDecimal("100"), 16, RoundingMode.HALF_EVEN)
            .divide(divisor, 16, RoundingMode.HALF_EVEN)
        val accrued = BigDecimal.valueOf(position.unpaidPrincipalPesewas)
            .multiply(periodRate)
            .multiply(BigDecimal.valueOf(elapsed))
            .divide(BigDecimal.valueOf(periodLength), 0, RoundingMode.HALF_EVEN)
            .longValueExact()
        val futureInterest = future.fold(0L) { s, i -> Math.addExact(s, i.unpaidInterestPesewas) }
        val capped = accrued.coerceIn(0L, futureInterest)
        return Math.addExact(pastInterest, capped).coerceAtMost(position.unpaidInterestPesewas)
    }

    private fun bpsOf(amount: Long, bps: Int): Long {
        if (amount == 0L || bps == 0) return 0L
        if (bps == 10_000) return amount
        return BigDecimal.valueOf(amount)
            .multiply(BigDecimal.valueOf(bps.toLong()))
            .divide(BigDecimal("10000"), 0, RoundingMode.HALF_EVEN)
            .longValueExact()
    }

    private fun ratioBps(part: Long, total: Long): Int {
        if (total == 0L || part == 0L) return 0
        return BigDecimal.valueOf(part)
            .multiply(BigDecimal("10000"))
            .divide(BigDecimal.valueOf(total), 0, RoundingMode.HALF_EVEN)
            .intValueExact()
    }
}
