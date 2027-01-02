package com.bluespark.domain

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import java.util.UUID

/**
 * Strict metadata checks, not actual identity verification or malware scanning.
 * Never store raw identity document numbers in logs or SMS.
 */
data class CustomerRegistration(
    val branchId: UUID,
    val customerReference: String,
    val fullName: String,
    val phoneE164: String,
    val businessType: String,
    val guarantorIds: List<UUID>,
    val documentIds: List<UUID>
)
class CustomerRegistrationPolicy {
    fun validate(record: CustomerRegistration, allowedBranchId: UUID): CustomerRegistration {
        require(record.branchId == allowedBranchId) { "Unauthorized customer branch" }
        require(record.customerReference.matches(Regex("[A-Z0-9][A-Z0-9_-]{5,49}")))
        require(record.fullName.trim().length in 3..180) { "Customer full name required" }
        require(record.phoneE164.matches(Regex("^\\+[1-9][0-9]{7,14}$"))) { "Customer phone must be valid E.164" }
        require(record.businessType.trim().length in 3..100)
        require(record.guarantorIds.size in 1..5 && record.guarantorIds.distinct().size == record.guarantorIds.size) {
            "At least one unique guarantor is required"
        }
        require(record.documentIds.isNotEmpty() && record.documentIds.size <= 20 &&
            record.documentIds.distinct().size==record.documentIds.size) {
            "One or more unique KYC document references are required"
        }
        return record.copy(fullName=record.fullName.trim(),businessType=record.businessType.trim())
    }
}
data class DocumentUploadMetadata(
    val branchId: UUID,
    val customerId: UUID,
    val objectKey: String,
    val mimeType: String,
    val lengthBytes: Long,
    val sha256Hex: String
)
class DocumentIntakePolicy {
    private val allowedMimes=setOf("application/pdf","image/jpeg","image/png")
    fun validate(meta: DocumentUploadMetadata): DocumentUploadMetadata {
        require(meta.objectKey.matches(Regex("[A-Za-z0-9/_-]{10,400}"))) { "Object key is unsafe" }
        require(meta.mimeType in allowedMimes) { "Unsupported document media type" }
        require(meta.lengthBytes in 1..10_000_000) { "Uploaded file exceeds 10MB" }
        require(meta.sha256Hex.matches(Regex("[a-f0-9]{64}"))) { "Missing SHA-256 document digest" }
        // No file is accepted automatically: content and antivirus inspection happen in a quarantined worker.
        return meta
    }
}
data class Consent(val subjectId: UUID, val smsAllowed: Boolean, val updatedAt: Instant, val source: String)
data class SmsIntent(
    val idempotencyKey: UUID,
    val customerId: UUID,
    val branchId: UUID,
    val consent: Consent,
    val template: String,
    val destinationE164: String,
    val scheduledAt: Instant
)
class SmsOutboxPolicy {
    private val allowedTemplates=setOf("LOAN_APPROVED","DISBURSEMENT_NOTICE","RECEIPT","PAYMENT_DUE","OVERDUE","LOAN_CLOSED")
    private val ghana=ZoneId.of("Africa/Accra")
    fun validate(message: SmsIntent): SmsIntent {
        require(message.consent.subjectId == message.customerId && message.consent.smsAllowed) { "SMS consent is missing" }
        require(message.template in allowedTemplates) { "Unknown SMS template" }
        require(message.destinationE164.matches(Regex("^\\+[1-9][0-9]{7,14}$"))) { "Invalid SMS destination" }
        require(message.consent.updatedAt <= message.scheduledAt) { "Consent must precede the message" }
        require(message.consent.source.trim().length in 3..120) { "Consent source required" }
        // No message transport here. Provider keys, retries, callback verification and outbox persistence
        // are separate tasks. Public prototype always has SMS_ENABLED=false.
        return message
    }
    fun nextSendWindow(instant: Instant): Instant {
        val local=instant.atZone(ghana)
        return if(local.hour in 8..18) instant
        else {
            val day=if(local.hour<8)local.toLocalDate()else local.toLocalDate().plusDays(1)
            day.atTime(8,0).atZone(ghana).toInstant()
        }
    }
}
data class DueInstalment(val id: UUID, val dueDate: LocalDate, val amountPesewas: Long, val paidPesewas: Long)
data class ArrearsItem(
    val instalmentId: UUID,
    val dueDate: LocalDate,
    val unpaidPesewas: Long,
    val daysLate: Long,
    val classification: String
)
class ArrearsEngine {
    fun assess(today: LocalDate, schedule: List<DueInstalment>): List<ArrearsItem> {
        require(schedule.size <= 500)
        require(schedule.map{it.id}.distinct().size==schedule.size)
        return schedule.mapNotNull { i ->
            require(i.amountPesewas>0 && i.paidPesewas in 0..i.amountPesewas)
            val remaining=i.amountPesewas-i.paidPesewas
            if(remaining==0L || i.dueDate>today)null
            else {
                val days=java.time.temporal.ChronoUnit.DAYS.between(i.dueDate,today)
                val bucket=when {
                    days==0L->"DUE_TODAY"
                    days<=30->"1_TO_30"
                    days<=60->"31_TO_60"
                    days<=90->"61_TO_90"
                    else->"OVER_90"
                }
                ArrearsItem(i.id,i.dueDate,remaining,days,bucket)
            }
        }.sortedWith(compareByDescending<ArrearsItem>{it.daysLate}.thenBy{it.dueDate})
    }
}
data class ChannelTotals(
    val cashPesewas: Long,
    val momoPesewas: Long,
    val bankPesewas: Long,
    val chequeClearedPesewas: Long
) {
    init { require(listOf(cashPesewas,momoPesewas,bankPesewas,chequeClearedPesewas).all{it>=0L}) }
}
data class ReconciliationDifference(val channel: String, val ledgerPesewas: Long, val statementPesewas: Long, val differencePesewas: Long)
data class ReconciliationResult(val balanced:Boolean,val differences: List<ReconciliationDifference>)
class ReconciliationEngine {
    fun reconcile(ledger: ChannelTotals,statement:ChannelTotals): ReconciliationResult {
        val rows=listOf(
            Triple("CASH",ledger.cashPesewas,statement.cashPesewas),
            Triple("MOMO",ledger.momoPesewas,statement.momoPesewas),
            Triple("BANK",ledger.bankPesewas,statement.bankPesewas),
            Triple("CLEARED_CHEQUES",ledger.chequeClearedPesewas,statement.chequeClearedPesewas)
        ).map { (name,recorded,external) ->
            ReconciliationDifference(name,recorded,external,Math.subtractExact(recorded,external))
        }
        return ReconciliationResult(rows.all{it.differencePesewas==0L},rows)
    }
}
