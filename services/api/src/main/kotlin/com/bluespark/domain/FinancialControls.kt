package com.bluespark.domain

import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import java.util.UUID

/**
 * Rules are expressed in pesewas, never Double. No interest-on-interest, hidden
 * daily flat fees or whole-principal default penalties.
 */
data class PenaltyPolicy(
    val version: String,
    val annualRatePercent: BigDecimal,
    val graceDays: Int,
    val minimumChargePesewas: Long = 0
) {
    init {
        require(version.matches(Regex("[A-Za-z0-9._-]{3,60}")))
        require(annualRatePercent >= BigDecimal.ZERO && annualRatePercent <= BigDecimal("100"))
        require(graceDays in 0..90)
        require(minimumChargePesewas == 0L) { "Minimum penalty fees are disabled pending legal review" }
    }
}
data class OverdueComponent(val unpaidOverduePesewas: Long, val dueDate: LocalDate)
data class PenaltyAssessment(
    val policyVersion: String,
    val assessedOn: LocalDate,
    val componentChargesPesewas: List<Long>,
    val totalPesewas: Long
)
class PenaltyEngine {
    fun assess(policy: PenaltyPolicy, overdue: List<OverdueComponent>, on: LocalDate): PenaltyAssessment {
        require(overdue.size <= 10_000)
        val charges=overdue.map { component ->
            require(component.unpaidOverduePesewas >= 0L)
            val days=ChronoUnit.DAYS.between(component.dueDate,on)
            val chargeDays=(days-policy.graceDays).coerceAtLeast(0)
            if(chargeDays == 0L || component.unpaidOverduePesewas == 0L) 0L
            else BigDecimal.valueOf(component.unpaidOverduePesewas)
                .multiply(policy.annualRatePercent)
                .multiply(BigDecimal.valueOf(chargeDays))
                .divide(BigDecimal("36500"),0,RoundingMode.HALF_EVEN).longValueExact()
        }
        return PenaltyAssessment(policy.version,on,charges,charges.fold(0L,Math::addExact))
    }
}

/**
 * Typed, immutable journal validation. Posting this to real financial accounts
 * requires a separate transactional repository with database-enforced balance checks,
 * idempotency, role authorization and an append-only audit, not built yet.
 */
enum class LedgerClass { ASSET, LIABILITY, EQUITY, INCOME, EXPENSE }
data class LedgerAccount(val id: UUID, val branchId: UUID, val code: String, val ledgerClass: LedgerClass) {
    init { require(code.matches(Regex("[A-Z0-9._-]{2,65}"))) }
}
data class JournalLine(val account: LedgerAccount, val debitPesewas: Long = 0L, val creditPesewas: Long = 0L) {
    init {
        require(debitPesewas >= 0 && creditPesewas >= 0)
        require((debitPesewas > 0) xor (creditPesewas > 0)) { "Exactly one posting direction must be positive" }
    }
}
data class BalancedJournal(
    val id: UUID, val branchId: UUID, val operationId: UUID, val sourceReference: String,
    val businessDate: LocalDate, val lines: List<JournalLine>,
    val totalDebitPesewas: Long, val totalCreditPesewas: Long
)
class JournalValidator {
    fun create(branchId:UUID, operationId:UUID, sourceReference:String,
               businessDate:LocalDate, lines:List<JournalLine>): BalancedJournal {
        require(sourceReference.matches(Regex("[A-Za-z0-9][A-Za-z0-9/_-]{5,79}")))
        require(lines.size in 2..100) { "A journal must have 2–100 lines" }
        require(lines.all { it.account.branchId == branchId }) { "A journal cannot cross branches" }
        val debits=lines.fold(0L) { a,l->Math.addExact(a,l.debitPesewas) }
        val credits=lines.fold(0L) { a,l->Math.addExact(a,l.creditPesewas) }
        require(debits > 0L && debits == credits) { "Double-entry journal is unbalanced" }
        return BalancedJournal(UUID.randomUUID(),branchId,operationId,sourceReference,businessDate,
            lines.toList(),debits,credits)
    }
}
