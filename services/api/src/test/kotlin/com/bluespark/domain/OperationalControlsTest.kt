package com.bluespark.domain

import java.time.Instant
import java.time.LocalDate
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class OperationalControlsTest {
    private val branch=UUID.randomUUID()
    private val customer=UUID.randomUUID()
    @Test fun `only branch authorized well formed registration is allowed`() {
        val request=CustomerRegistration(branch,"BS-TEST-001","Demo Test Customer","+233501234567",
            "Trading",listOf(UUID.randomUUID()),listOf(UUID.randomUUID()))
        assertEquals(request,CustomerRegistrationPolicy().validate(request,branch))
        assertFailsWith<IllegalArgumentException>{CustomerRegistrationPolicy().validate(request,UUID.randomUUID())}
        assertFailsWith<IllegalArgumentException>{CustomerRegistrationPolicy().validate(request.copy(phoneE164="0501234567"),branch)}
        assertFailsWith<IllegalArgumentException>{CustomerRegistrationPolicy().validate(request.copy(guarantorIds=emptyList()),branch)}
    }
    @Test fun `document metadata rejects untrusted media and oversized uploads`() {
        val meta=DocumentUploadMetadata(branch,customer,"documents/demo/sample-file-001","application/pdf",2048,"a".repeat(64))
        assertEquals(meta,DocumentIntakePolicy().validate(meta))
        assertFailsWith<IllegalArgumentException>{DocumentIntakePolicy().validate(meta.copy(mimeType="text/html"))}
        assertFailsWith<IllegalArgumentException>{DocumentIntakePolicy().validate(meta.copy(lengthBytes=10_000_001))}
        assertFailsWith<IllegalArgumentException>{DocumentIntakePolicy().validate(meta.copy(objectKey="../../../secret.pdf"))}
    }
    @Test fun `SMS outbox requires explicit consent and approved template`() {
        val now=Instant.parse("2026-12-27T12:00:00Z")
        val consent=Consent(customer,true,now.minusSeconds(3600),"Signed form")
        val message=SmsIntent(UUID.randomUUID(),customer,branch,consent,"RECEIPT","+233501234567",now)
        assertEquals(message,SmsOutboxPolicy().validate(message))
        assertFailsWith<IllegalArgumentException>{SmsOutboxPolicy().validate(message.copy(consent=consent.copy(smsAllowed=false)))}
        assertFailsWith<IllegalArgumentException>{SmsOutboxPolicy().validate(message.copy(template="CREDIT_MARKETING"))}
        assertEquals(Instant.parse("2026-12-28T08:00:00Z"),SmsOutboxPolicy().nextSendWindow(Instant.parse("2026-12-27T20:10:00Z")))
    }
    @Test fun `arrears calculate late days only for unpaid due schedule`() {
        val today=LocalDate.parse("2026-12-27")
        val id=UUID.randomUUID()
        val due=DueInstalment(id,today.minusDays(31),20_000,5_000)
        val current=DueInstalment(UUID.randomUUID(),today,30_000,0)
        val future=DueInstalment(UUID.randomUUID(),today.plusDays(7),20_000,0)
        val settled=DueInstalment(UUID.randomUUID(),today.minusDays(50),12_000,12_000)
        val cases=ArrearsEngine().assess(today,listOf(due,current,future,settled))
        assertEquals(2,cases.size)
        assertEquals(31L,cases.first().daysLate)
        assertEquals(15_000L,cases.first().unpaidPesewas)
        assertEquals("31_TO_60",cases.first().classification)
        assertEquals("DUE_TODAY",cases.last().classification)
    }
    @Test fun `cash bank momo and cleared cheque reconciliation exposes precise variances`() {
        val ledger=ChannelTotals(100_000,125_000,400_000,0)
        val bank=ChannelTotals(100_000,125_000,397_500,0)
        val report=ReconciliationEngine().reconcile(ledger,bank)
        assertFalse(report.balanced)
        assertEquals(2_500L,report.differences.single{it.channel=="BANK"}.differencePesewas)
        assertTrue(ReconciliationEngine().reconcile(ledger,ledger).balanced)
    }
}
