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
enum class Decision { SUBMITTED, RECOMMENDED, APPROVED, REJECTED, DISBURSED, PAYMENT_RECORDED, CHEQUE_CLEARED, CHEQUE_BOUNCED, REVERSAL_REQUESTED, REVERSAL_APPROVED, COLLATERAL_REFUND_REQUESTED, COLLATERAL_REFUND_APPROVED, COLLATERAL_REFUND_CONFIRMED, CLOSED }
enum class Channel { CASH, MOMO, BANK_TRANSFER, CHEQUE }
enum class CollectionState { PENDING_CLEARANCE, POSTED, REVERSED }
enum class CollateralRefundState { REQUESTED, APPROVED, CONFIRMED }
data class CollateralRefund(val id: UUID, val amountPesewas: Long, val requestedBy: UUID, val reason: String, val state: CollateralRefundState, val approvedBy: UUID? = null, val confirmedBy: UUID? = null, val externalReference: String? = null)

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
    val collateralRefunds: List<CollateralRefund> = emptyList(),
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
        // Pending cheques do not count as posted collections, but reserve capacity to prevent accidental overcollection.
        val pending=loan.collections.filter { it.state == CollectionState.PENDING_CLEARANCE }
            .fold(0L) { total,p -> Math.addExact(total,p.amountPesewas) }
        val available=Math.subtractExact(Math.subtractExact(loan.contractedRepaymentPesewas,alreadyPosted),pending)
        require(amountPesewas <= available) { "Collection exceeds outstanding amount including pending cheques" }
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

    fun rejectUnclearedCheque(loan: LoanRecord, actor: StaffIdentity, expectedVersion: Long,
                             paymentId: UUID, explanation: String, at: Instant = Instant.now()): LoanRecord {
        checkVersion(loan,expectedVersion); role(actor,StaffRole.TREASURY); sameBranch(actor,loan)
        val payment=loan.collections.singleOrNull { it.id==paymentId } ?: throw IllegalArgumentException("Cheque not found")
        require(payment.channel==Channel.CHEQUE && payment.state==CollectionState.PENDING_CLEARANCE) { "Only pending cheques can be rejected" }
        require(actor.id != payment.submittedBy) { "Cheque rejection requires a second staff member" }
        val why=reason(explanation)
        val updated=loan.copy(collections=loan.collections.map {
            if(it.id==paymentId)it.copy(state=CollectionState.REVERSED,reversedBy=actor.id,reason=why) else it
        })
        return append(updated,actor,Decision.CHEQUE_BOUNCED,at,"Uncleared cheque rejected: "+why)
    }

    fun requestReversal(loan: LoanRecord, actor: StaffIdentity, expectedVersion: Long, paymentId: UUID,
                        explanation: String, at: Instant = Instant.now()): LoanRecord {
        checkVersion(loan, expectedVersion);role(actor,StaffRole.CASHIER);sameBranch(actor,loan)
        val payment=loan.collections.singleOrNull { it.id == paymentId } ?: throw IllegalArgumentException("Collection not found")
        require(loan.state == LoanState.DISBURSED && loan.collateralRefunds.isEmpty()) { "Reversal requires an open loan without collateral refund activity; escalate exceptions for controlled correction" }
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
        require(loan.state == LoanState.DISBURSED && loan.collateralRefunds.isEmpty() && payment.state == CollectionState.POSTED &&
            payment.reversalRequestedBy != null && actor.id != payment.reversalRequestedBy &&
            actor.id != payment.submittedBy) { "Independent Head Office approval is required for reversal" }
        val updated=loan.copy(collections=loan.collections.map {
            if(it.id==paymentId)it.copy(state=CollectionState.REVERSED,reversedBy=actor.id) else it
        })
        return append(updated,actor,Decision.REVERSAL_APPROVED,at,"Authorized reversal of payment "+payment.reference)
    }

    /** Approvals do not move actual money. A separate cashier confirmation with a reference is required. */
    fun requestCollateralRefund(loan: LoanRecord, actor: StaffIdentity, expectedVersion: Long,
                                amountPesewas: Long, explanation: String,
                                at: Instant = Instant.now()): LoanRecord {
        checkVersion(loan,expectedVersion);role(actor,StaffRole.TREASURY);sameBranch(actor,loan)
        require(loan.state==LoanState.DISBURSED && loan.outstandingPesewas==0L) {
            "Collateral refund requires settled loan obligation"
        }
        require(loan.collections.none { it.state == CollectionState.POSTED && it.reversalRequestedBy != null }) { "Resolve outstanding collection reversal requests before a refund" }
        require(amountPesewas>0 && amountPesewas<=loan.cashCollateralHeldPesewas) { "Invalid collateral refund amount" }
        val pending=loan.collateralRefunds.filter { it.state!=CollateralRefundState.CONFIRMED }
            .fold(0L){sum,r->Math.addExact(sum,r.amountPesewas)}
        require(amountPesewas<=loan.cashCollateralHeldPesewas-pending) { "Collateral already reserved for refund" }
        val request=CollateralRefund(UUID.randomUUID(),amountPesewas,actor.id,reason(explanation),CollateralRefundState.REQUESTED)
        return append(loan.copy(collateralRefunds=loan.collateralRefunds+request),
            actor,Decision.COLLATERAL_REFUND_REQUESTED,at,"Collateral refund requested")
    }

    fun approveCollateralRefund(loan: LoanRecord, actor: StaffIdentity, expectedVersion: Long,
                                requestId: UUID, at: Instant = Instant.now()): LoanRecord {
        checkVersion(loan,expectedVersion);role(actor,StaffRole.HEAD_OFFICE)
        val req=loan.collateralRefunds.singleOrNull { it.id==requestId } ?: throw IllegalArgumentException("Refund request not found")
        require(loan.state==LoanState.DISBURSED && loan.outstandingPesewas==0L &&
            req.state==CollateralRefundState.REQUESTED && actor.id != req.requestedBy) {
            "Independent Head Office collateral refund approval is required"
        }
        val updated=loan.copy(collateralRefunds=loan.collateralRefunds.map {
            if(it.id==requestId)it.copy(state=CollateralRefundState.APPROVED,approvedBy=actor.id) else it
        })
        return append(updated,actor,Decision.COLLATERAL_REFUND_APPROVED,at,"Collateral refund authorized, not yet paid")
    }

    fun confirmCollateralRefund(loan: LoanRecord, actor: StaffIdentity, expectedVersion: Long,
                                requestId: UUID, paymentReference: String,
                                at: Instant = Instant.now()): LoanRecord {
        checkVersion(loan,expectedVersion);role(actor,StaffRole.CASHIER);sameBranch(actor,loan)
        val req=loan.collateralRefunds.singleOrNull { it.id==requestId } ?: throw IllegalArgumentException("Refund request not found")
        require(loan.state==LoanState.DISBURSED && loan.outstandingPesewas==0L) { "Loan must still be settled before refund confirmation" }
        require(req.state==CollateralRefundState.APPROVED && req.approvedBy!=null &&
            actor.id!=req.approvedBy && actor.id!=req.requestedBy) { "Cashier must confirm a separately approved refund" }
        val ref=paymentReference.trim()
        require(ref.matches(Regex("[A-Za-z0-9][A-Za-z0-9/_-]{5,79}"))) { "Unique refund reference required" }
        require(loan.collateralRefunds.none { it.externalReference.equals(ref,ignoreCase=true) }) { "Duplicate collateral reference" }
        require(req.amountPesewas<=loan.cashCollateralHeldPesewas) { "Collateral liability already settled" }
        val updated=loan.copy(
            cashCollateralHeldPesewas=loan.cashCollateralHeldPesewas-req.amountPesewas,
            collateralRefunds=loan.collateralRefunds.map { if(it.id==requestId)
                it.copy(state=CollateralRefundState.CONFIRMED,confirmedBy=actor.id,externalReference=ref) else it }
        )
        return append(updated,actor,Decision.COLLATERAL_REFUND_CONFIRMED,at,"Recorded collateral payment reference")
    }

    fun close(loan: LoanRecord, actor: StaffIdentity, expectedVersion: Long,
              at: Instant = Instant.now()): LoanRecord {
        checkVersion(loan, expectedVersion);role(actor,StaffRole.TREASURY);sameBranch(actor,loan)
        require(loan.state == LoanState.DISBURSED) { "Only disbursed loans can close" }
        require(loan.outstandingPesewas == 0L) { "Unsettled obligation prevents closure" }
        require(loan.cashCollateralHeldPesewas == 0L) { "Collateral balance must be fully applied or refunded" }
        require(loan.collections.none { it.state == CollectionState.POSTED && it.reversalRequestedBy != null }) { "Pending reversal prevents closure" }
        require(loan.collections.none { it.state == CollectionState.PENDING_CLEARANCE }) { "Uncleared cheques prevent closure" }
        return append(loan,actor,Decision.CLOSED,at,"Full settlement verified",LoanState.CLOSED)
    }
}
