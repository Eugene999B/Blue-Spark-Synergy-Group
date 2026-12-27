package com.bluespark.domain

import java.time.Instant
import java.util.UUID

/**
 * Security-first lending domain model. This module has NO HTTP mutation endpoints,
 * credentials, database access, or external money movement. Transitions are pure,
 * immutable and testable; only future authenticated persistence may invoke them.
 */
enum class StaffRole { ORIGINATOR, BRANCH_MANAGER, HEAD_OFFICE, CASHIER, TREASURY, AUDITOR }
enum class LoanState { DRAFT, SUBMITTED, BRANCH_RECOMMENDED, APPROVED, REJECTED, DISBURSED, CLOSED }
enum class Decision { SUBMITTED, RECOMMENDED, APPROVED, REJECTED, DISBURSED, PAYMENT_RECORDED, CHEQUE_CLEARED, REVERSAL_REQUESTED, REVERSAL_APPROVED, CLOSED }
enum class Channel { CASH, MOMO, BANK_TRANSFER, CHEQUE }
enum class CollectionState { PENDING_CLEARANCE, POSTED, REVERSED }

data class StaffIdentity(val id: UUID, val role: StaffRole, val branchId: UUID? = null) {
    init { require(role == StaffRole.HEAD_OFFICE || role == StaffRole.AUDITOR || branchId != null) { "Branch-bound staff require an assigned branch" } }
}
data class DomainEvent(
    val id: UUID, val loanId: UUID, val actorId: UUID, val decision: Decision,
    val at: Instant, val comment: String, val from: LoanState, val to: LoanState
)
data class Collection(
    val id: UUID, val loanId: UUID, val channel: Channel, val reference: String,
    val amountPesewas: Long, val submittedBy: UUID, val state: CollectionState,
    val createdAt: Instant, val clearedBy: UUID? = null, val reversedBy: UUID? = null,
    val reversalRequestedBy: UUID? = null, val reason: String? = null
)
data class LoanRecord(
    val id: UUID,
    val branchId: UUID,
    val customerId: UUID,
    val principalPesewas: Long,
    val contractedRepaymentPesewas: Long,
    val purpose: String,
    val createdBy: UUID,
    val state: LoanState,
    val version: Long,
    val managerId: UUID? = null,
    val headOfficeId: UUID? = null,
    val disbursementReference: String? = null,
    val disbursedAt: Instant? = null,
    val cashCollateralHeldPesewas: Long = 0L,
    val collections: List<Collection> = emptyList(),
    val events: List<DomainEvent> = emptyList(),
    val policyVersion: String
) {
    val collectedPesewas: Long get() = collections.filter { it.state == CollectionState.POSTED }
        .fold(0L) { sum, payment -> Math.addExact(sum, payment.amountPesewas) }
    val outstandingPesewas: Long get() = Math.subtractExact(contractedRepaymentPesewas, collectedPesewas)
}

/** All commands require an expected version: stale browser tabs may not overwrite approvals. */
class LoanLifecycle {
    private fun checkVersion(loan: LoanRecord, expected: Long) {
        require(expected == loan.version) { "Concurrent update: refresh this loan before continuing" }
    }
    private fun sameBranch(actor: StaffIdentity, loan: LoanRecord) {
        require(actor.branchId == loan.branchId) { "Permission denied: unauthorized branch" }
    }
    private fun role(actor: StaffIdentity, required: StaffRole) {
        require(actor.role == required) { "Permission denied: restricted staff function" }
    }
    private fun uniqueActor(actor: StaffIdentity, loan: LoanRecord) {
        require(actor.id != loan.createdBy && actor.id != loan.managerId && actor.id != loan.headOfficeId) {
            "A maker or previous approver cannot authorize this transaction"
        }
    }
    private fun reason(value: String): String {
        val clean = value.trim()
        require(clean.length in 4..500) { "Reason must be 4–500 characters" }
        return clean
    }
    private fun append(loan: LoanRecord, actor: StaffIdentity, decision: Decision, at: Instant,
                       comment: String, next: LoanState = loan.state): LoanRecord {
        val event = DomainEvent(UUID.randomUUID(), loan.id, actor.id, decision, at, comment, loan.state, next)
        return loan.copy(state = next, version = Math.addExact(loan.version, 1), events = loan.events + event)
    }

    fun draft(actor: StaffIdentity, branchId: UUID, customerId: UUID,
              principalPesewas: Long, contractedRepaymentPesewas: Long,
              purpose: String, policyVersion: String, cashCollateralHeldPesewas: Long = 0L): LoanRecord {
        role(actor, StaffRole.ORIGINATOR)
        require(actor.branchId == branchId) { "Permission denied: unauthorized branch" }
        require(principalPesewas > 0 && contractedRepaymentPesewas >= principalPesewas) { "Invalid loan obligation" }
        require(cashCollateralHeldPesewas >= 0) { "Invalid cash collateral balance" }
        require(purpose.trim().length in 5..240) { "Loan purpose must be 5–240 characters" }
        require(policyVersion.matches(Regex("[A-Za-z0-9._-]{3,60}"))) { "Approved policy version is required" }
        return LoanRecord(UUID.randomUUID(), branchId, customerId, principalPesewas, contractedRepaymentPesewas,
            purpose.trim(), actor.id, LoanState.DRAFT, 0, cashCollateralHeldPesewas = cashCollateralHeldPesewas,
            policyVersion = policyVersion)
    }

    fun submit(loan: LoanRecord, actor: StaffIdentity, expectedVersion: Long, at: Instant = Instant.now()): LoanRecord {
        checkVersion(loan, expectedVersion)
        role(actor, StaffRole.ORIGINATOR); sameBranch(actor, loan)
        require(actor.id == loan.createdBy) { "Only the originating officer can submit this draft" }
        require(loan.state == LoanState.DRAFT) { "Draft-only transition" }
        return append(loan, actor, Decision.SUBMITTED, at, "Submitted for branch review", LoanState.SUBMITTED)
    }

    fun branchReview(loan: LoanRecord, actor: StaffIdentity, expectedVersion: Long,
                     comment: String, at: Instant = Instant.now()): LoanRecord {
        checkVersion(loan, expectedVersion)
        role(actor, StaffRole.BRANCH_MANAGER); sameBranch(actor, loan); uniqueActor(actor, loan)
        require(loan.state == LoanState.SUBMITTED) { "Loan is not awaiting branch review" }
        val updated = loan.copy(managerId = actor.id)
        return append(updated, actor, Decision.RECOMMENDED, at, reason(comment), LoanState.BRANCH_RECOMMENDED)
    }

    fun headOfficeReview(loan: LoanRecord, actor: StaffIdentity, expectedVersion: Long, approve: Boolean,
                         comment: String, at: Instant = Instant.now()): LoanRecord {
        checkVersion(loan, expectedVersion)
        role(actor, StaffRole.HEAD_OFFICE); uniqueActor(actor, loan)
        require(loan.state == LoanState.BRANCH_RECOMMENDED && loan.managerId != null) {
            "Final Head Office review requires a separate branch recommendation"
        }
        val updated = loan.copy(headOfficeId = actor.id)
        return append(updated, actor, if(approve) Decision.APPROVED else Decision.REJECTED, at,
            reason(comment), if(approve) LoanState.APPROVED else LoanState.REJECTED)
    }

    fun registerDisbursement(loan: LoanRecord, actor: StaffIdentity, expectedVersion: Long,
                             paymentReference: String, at: Instant = Instant.now()): LoanRecord {
        checkVersion(loan, expectedVersion)
        role(actor, StaffRole.CASHIER); sameBranch(actor, loan); uniqueActor(actor, loan)
        require(loan.state == LoanState.APPROVED && loan.headOfficeId != null) { "Final Head Office approval is required" }
        require(loan.disbursementReference == null && loan.disbursedAt == null) { "Disbursement already recorded" }
        val ref = paymentReference.trim()
        require(ref.matches(Regex("[A-Za-z0-9][A-Za-z0-9/_-]{5,79}"))) { "Valid payment reference required" }
        return append(loan.copy(disbursementReference=ref, disbursedAt=at), actor,
            Decision.DISBURSED, at, "Disbursement reference recorded", LoanState.DISBURSED)
    }

    fun recordCollection(loan: LoanRecord, actor: StaffIdentity, expectedVersion: Long,
                         channel: Channel, reference: String, amountPesewas: Long,
                         at: Instant = Instant.now()): LoanRecord {
        checkVersion(loan, expectedVersion)
        role(actor, StaffRole.CASHIER); sameBranch(actor, loan)
        require(loan.state == LoanState.DISBURSED) { "Cannot collect before a recorded disbursement" }
        require(amountPesewas > 0) { "Collection amount must be positive" }
        val ref = reference.trim()
        require(ref.matches(Regex("[A-Za-z0-9][A-Za-z0-9/_-]{5,79}"))) { "A valid collection reference is required" }
        require(loan.collections.none { it.reference.equals(ref, ignoreCase=true) }) { "Duplicate collection reference" }
        val alreadyPosted = loan.collectedPesewas
        // An uncleared cheque reserves nothing: funds are not posted until independently cleared.
        if(channel != Channel.CHEQUE)
            require(amountPesewas <= Math.subtractExact(loan.contractedRepaymentPesewas, alreadyPosted)) {
                "Collection exceeds contracted outstanding amount"
            }
        val payment=Collection(UUID.randomUUID(),loan.id,channel,ref,amountPesewas,actor.id,
            if(channel == Channel.CHEQUE) CollectionState.PENDING_CLEARANCE else CollectionState.POSTED,at)
        val updated=loan.copy(collections=loan.collections+payment)
        return append(updated,actor,Decision.PAYMENT_RECORDED,at,"Collection ${channel.name} / $ref")
    }

    fun clearCheque(loan: LoanRecord, actor: StaffIdentity, expectedVersion: Long, paymentId: UUID,
                    at: Instant = Instant.now()): LoanRecord {
        checkVersion(loan, expectedVersion)
        role(actor, StaffRole.TREASURY); sameBranch(actor,loan)
        val payment=loan.collections.singleOrNull { it.id == paymentId } ?: throw IllegalArgumentException("Cheque not found")
        require(payment.channel == Channel.CHEQUE && payment.state == CollectionState.PENDING_CLEARANCE) {
            "Only pending cheques can be cleared"
        }
        require(actor.id != payment.submittedBy) { "Cheque clearing requires an independent staff member" }
        require(payment.amountPesewas <= loan.outstandingPesewas) { "Cheque would overpay the outstanding loan" }
        val updated=loan.copy(collections=loan.collections.map { if(it.id==paymentId) it.copy(state=CollectionState.POSTED,clearedBy=actor.id) else it })
        return append(updated,actor,Decision.CHEQUE_CLEARED,at,"Cheque verified and cleared")
    }

    fun requestReversal(loan: LoanRecord, actor: StaffIdentity, expectedVersion: Long, paymentId: UUID,
                        explanation: String, at: Instant = Instant.now()): LoanRecord {
        checkVersion(loan, expectedVersion);role(actor,StaffRole.CASHIER);sameBranch(actor,loan)
        val payment=loan.collections.singleOrNull { it.id == paymentId } ?: throw IllegalArgumentException("Collection not found")
        require(payment.state == CollectionState.POSTED && payment.reversalRequestedBy == null) { "Posted and unreversed collection required" }
        val updated=loan.copy(collections=loan.collections.map {
            if(it.id==paymentId)it.copy(reversalRequestedBy=actor.id,reason=reason(explanation)) else it
        })
        return append(updated,actor,Decision.REVERSAL_REQUESTED,at,"Reversal proposed: "+reason(explanation))
    }

    fun approveReversal(loan: LoanRecord, actor: StaffIdentity, expectedVersion: Long, paymentId: UUID,
                        at: Instant = Instant.now()): LoanRecord {
        checkVersion(loan, expectedVersion);role(actor,StaffRole.HEAD_OFFICE)
        val payment=loan.collections.singleOrNull { it.id == paymentId } ?: throw IllegalArgumentException("Collection not found")
        require(loan.state == LoanState.DISBURSED && payment.state == CollectionState.POSTED &&
            payment.reversalRequestedBy != null && actor.id != payment.reversalRequestedBy &&
            actor.id != payment.submittedBy) { "Independent Head Office approval is required for reversal" }
        val updated=loan.copy(collections=loan.collections.map {
            if(it.id==paymentId)it.copy(state=CollectionState.REVERSED,reversedBy=actor.id) else it
        })
        return append(updated,actor,Decision.REVERSAL_APPROVED,at,"Authorized reversal of payment "+payment.reference)
    }

    fun close(loan: LoanRecord, actor: StaffIdentity, expectedVersion: Long,
              at: Instant = Instant.now()): LoanRecord {
        checkVersion(loan, expectedVersion);role(actor,StaffRole.TREASURY);sameBranch(actor,loan)
        require(loan.state == LoanState.DISBURSED) { "Only disbursed loans can close" }
        require(loan.outstandingPesewas == 0L) { "Unsettled obligation prevents closure" }
        require(loan.cashCollateralHeldPesewas == 0L) { "Collateral balance must be fully applied or refunded" }
        require(loan.collections.none { it.state == CollectionState.PENDING_CLEARANCE }) { "Uncleared cheques prevent closure" }
        return append(loan,actor,Decision.CLOSED,at,"Full settlement verified",LoanState.CLOSED)
    }
}
