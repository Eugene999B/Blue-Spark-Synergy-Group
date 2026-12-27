package com.bluespark.domain

import java.time.Instant
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

class LoanLifecycleTest {
    private val engine=LoanLifecycle()
    private val branch=UUID.randomUUID()
    private val otherBranch=UUID.randomUUID()
    private val customer=UUID.randomUUID()
    private val originator=StaffIdentity(UUID.randomUUID(),StaffRole.ORIGINATOR,branch)
    private val manager=StaffIdentity(UUID.randomUUID(),StaffRole.BRANCH_MANAGER,branch)
    private val head=StaffIdentity(UUID.randomUUID(),StaffRole.HEAD_OFFICE)
    private val head2=StaffIdentity(UUID.randomUUID(),StaffRole.HEAD_OFFICE)
    private val cashier=StaffIdentity(UUID.randomUUID(),StaffRole.CASHIER,branch)
    private val treasury=StaffIdentity(UUID.randomUUID(),StaffRole.TREASURY,branch)
    private val eventAt=Instant.parse("2026-12-27T10:00:00Z")
    private fun draft()=engine.draft(originator,branch,customer,1_000_000,1_060_000,"Trade working capital","POLICY-2026-1")
    private fun approved():LoanRecord {
        val a=draft()
        val b=engine.submit(a,originator,a.version,eventAt)
        val c=engine.branchReview(b,manager,b.version,"Verified business assessment",eventAt)
        return engine.headOfficeReview(c,head,c.version,true,"Affordability reviewed and approved",eventAt)
    }
    private fun disbursed():LoanRecord {
        val a=approved()
        return engine.registerDisbursement(a,cashier,a.version,"MOMO-DEMO-00001",eventAt)
    }

    @Test fun `requires independent branch and head office approval before disbursement`() {
        val a=draft()
        assertFailsWith<IllegalArgumentException>{engine.registerDisbursement(a,cashier,0,"MOMO-DEMO-00001")}
        val submitted=engine.submit(a,originator,0,eventAt)
        assertFailsWith<IllegalArgumentException>{engine.headOfficeReview(submitted,head,1,true,"Approved without BM")}
        val recommendation=engine.branchReview(submitted,manager,1,"Verified business assessment",eventAt)
        val authorized=engine.headOfficeReview(recommendation,head,2,true,"Full review and approval",eventAt)
        val disb=engine.registerDisbursement(authorized,cashier,3,"MOMO-DEMO-00001",eventAt)
        assertEquals(LoanState.DISBURSED,disb.state)
        assertEquals(4L,disb.version)
        assertEquals(4,disb.events.size)
        assertEquals(eventAt,disb.disbursedAt)
        assertEquals(LoanState.DRAFT,a.state)
        assertEquals(0,a.events.size)
        assertNotEquals(a,disb)
    }
    @Test fun `branch controls restrict even valid staff roles`() {
        val otherManager=StaffIdentity(UUID.randomUUID(),StaffRole.BRANCH_MANAGER,otherBranch)
        val submitted=engine.submit(draft(),originator,0,eventAt)
        assertFailsWith<IllegalArgumentException>{engine.branchReview(submitted,otherManager,1,"Manager from another branch")}
        val remoteCashier=StaffIdentity(UUID.randomUUID(),StaffRole.CASHIER,otherBranch)
        val ready=approved()
        assertFailsWith<IllegalArgumentException>{engine.registerDisbursement(ready,remoteCashier,3,"MOMO-DEMO-00001")}
    }
    @Test fun `optimistic version rejects concurrent or replayed submissions`() {
        val a=draft()
        val b=engine.submit(a,originator,0,eventAt)
        assertFailsWith<IllegalArgumentException>{engine.submit(b,originator,0,eventAt)}
    }
    @Test fun `rejected applications cannot ever be disbursed`() {
        val a=draft();val b=engine.submit(a,originator,0,eventAt)
        val c=engine.branchReview(b,manager,1,"Verified business assessment",eventAt)
        val rejected=engine.headOfficeReview(c,head,2,false,"Insufficient repayment capacity",eventAt)
        assertEquals(LoanState.REJECTED,rejected.state)
        assertFailsWith<IllegalArgumentException>{engine.registerDisbursement(rejected,cashier,3,"MOMO-DEMO-00001")}
    }
    @Test fun `duplicate reference is rejected even with different case`() {
        val a=disbursed()
        val b=engine.recordCollection(a,cashier,a.version,Channel.MOMO,"TX-DEMO-11111",12300,eventAt)
        assertFailsWith<IllegalArgumentException>{
            engine.recordCollection(b,cashier,b.version,Channel.MOMO,"tx-demo-11111",12300,eventAt)
        }
        assertEquals(12_300L,b.collectedPesewas)
    }
    @Test fun `uncleared cheque is pending and independent treasury approval applies it`() {
        val a=disbursed()
        val b=engine.recordCollection(a,cashier,a.version,Channel.CHEQUE,"CHK-DEMO-22222",25000,eventAt)
        assertEquals(0,b.collectedPesewas)
        assertEquals(CollectionState.PENDING_CLEARANCE,b.collections.single().state)
        assertFailsWith<IllegalArgumentException>{engine.close(b,treasury,b.version,eventAt)}
        val t=engine.clearCheque(b,treasury,b.version,b.collections.single().id,eventAt)
        assertEquals(25_000L,t.collectedPesewas)
        assertEquals(1_035_000L,t.outstandingPesewas)
        assertFailsWith<IllegalArgumentException>{engine.clearCheque(t,treasury,t.version,t.collections.single().id,eventAt)}
    }
    @Test fun `collection cannot overpay contracted obligation`() {
        val a=disbursed()
        assertFailsWith<IllegalArgumentException>{engine.recordCollection(a,cashier,a.version,Channel.CASH,"CASH-DEMO-33333",1_060_001,eventAt)}
        val b=engine.recordCollection(a,cashier,a.version,Channel.CASH,"CASH-DEMO-33333",1_060_000,eventAt)
        assertEquals(0L,b.outstandingPesewas)
        assertEquals(LoanState.CLOSED,engine.close(b,treasury,b.version,eventAt).state)
    }
    @Test fun `reversal requires request then independent head office approval`() {
        val a=disbursed()
        val paid=engine.recordCollection(a,cashier,a.version,Channel.BANK_TRANSFER,"BANK-DEMO-44444",30000,eventAt)
        val p=paid.collections.single()
        assertFailsWith<IllegalArgumentException>{engine.approveReversal(paid,head2,paid.version,p.id,eventAt)}
        val request=engine.requestReversal(paid,cashier,paid.version,p.id,"Duplicate banking settlement reversed",eventAt)
        assertEquals(30_000L,request.collectedPesewas)
        val approved=engine.approveReversal(request,head2,request.version,p.id,eventAt)
        assertEquals(0L,approved.collectedPesewas)
        assertEquals(CollectionState.REVERSED,approved.collections.single().state)
        assertEquals(head2.id,approved.collections.single().reversedBy)
        assertFailsWith<IllegalArgumentException>{engine.approveReversal(approved,head2,approved.version,p.id,eventAt)}
    }
    @Test fun `must settle and release cash collateral before loan closes`() {
        val secured=engine.draft(originator,branch,customer,1_000_000,1_060_000,"Trade working capital","POLICY-2026-1",cashCollateralHeldPesewas=40_000)
        val b=engine.submit(secured,originator,0,eventAt)
        val c=engine.branchReview(b,manager,1,"Branch recommendation completed",eventAt)
        val d=engine.headOfficeReview(c,head,2,true,"Approved by head office reviewer",eventAt)
        val dis=engine.registerDisbursement(d,cashier,3,"BANK-DEMO-55555",eventAt)
        val paid=engine.recordCollection(dis,cashier,4,Channel.MOMO,"MOMO-DEMO-55555",1_060_000,eventAt)
        assertFailsWith<IllegalArgumentException>{engine.close(paid,treasury,paid.version,eventAt)}
    }
    @Test fun `independent collateral refund completes collateral liability before closure`() {
        val original=engine.draft(originator,branch,customer,1_000_000,1_060_000,
            "Trade working capital","POLICY-2026-1",cashCollateralHeldPesewas=40_000)
        val b=engine.submit(original,originator,0,eventAt)
        val c=engine.branchReview(b,manager,1,"Branch assessment completed",eventAt)
        val d=engine.headOfficeReview(c,head,2,true,"Approved subject to collateral",eventAt)
        val e=engine.registerDisbursement(d,cashier,3,"BANK-DEMO-60001",eventAt)
        val f=engine.recordCollection(e,cashier,4,Channel.MOMO,"MOMO-DEMO-60001",1_060_000,eventAt)
        val pending=engine.requestCollateralRefund(f,treasury,5,40_000,"Collateral fully refundable",eventAt)
        assertEquals(40_000L,pending.cashCollateralHeldPesewas)
        assertFailsWith<IllegalArgumentException>{engine.close(pending,treasury,pending.version,eventAt)}
        val requestId=pending.collateralRefunds.single().id
        val signed=engine.approveCollateralRefund(pending,head2,pending.version,requestId,eventAt)
        assertEquals(CollateralRefundState.APPROVED,signed.collateralRefunds.single().state)
        assertEquals(40_000L,signed.cashCollateralHeldPesewas)
        val recorded=engine.confirmCollateralRefund(signed,cashier,signed.version,requestId,"RFND-DEMO-60001",eventAt)
        assertEquals(0L,recorded.cashCollateralHeldPesewas)
        assertEquals(CollateralRefundState.CONFIRMED,recorded.collateralRefunds.single().state)
        assertEquals(LoanState.CLOSED,engine.close(recorded,treasury,recorded.version,eventAt).state)
    }
    @Test fun `uncleared cheques reserve available obligation and can be rejected`() {
        val original=disbursed()
        val pending=engine.recordCollection(original,cashier,original.version,Channel.CHEQUE,
            "CHK-DEMO-70001",600_000,eventAt)
        assertFailsWith<IllegalArgumentException>{
            engine.recordCollection(pending,cashier,pending.version,Channel.MOMO,"MOMO-DEMO-70002",500_000,eventAt)
        }
        val rejected=engine.rejectUnclearedCheque(pending,treasury,pending.version,
            pending.collections.single().id,"Cheque returned unpaid by bank",eventAt)
        assertEquals(0L,rejected.collectedPesewas)
        assertEquals(CollectionState.REVERSED,rejected.collections.single().state)
        val posted=engine.recordCollection(rejected,cashier,rejected.version,Channel.MOMO,
            "MOMO-DEMO-70002",500_000,eventAt)
        assertEquals(500_000L,posted.collectedPesewas)
    }
    @Test fun `invalid roles and amounts are rejected`() {
        assertFailsWith<IllegalArgumentException>{engine.draft(manager,branch,customer,100,100,"Working capital","POLICY-2026-1")}
        assertFailsWith<IllegalArgumentException>{engine.draft(originator,branch,customer,0,100,"Working capital","POLICY-2026-1")}
        assertFailsWith<IllegalArgumentException>{engine.draft(originator,branch,customer,100,99,"Working capital","POLICY-2026-1")}
        val a=disbursed()
        assertFailsWith<IllegalArgumentException>{engine.recordCollection(a,cashier,a.version,Channel.MOMO,"REF-12345",-10,eventAt)}
        assertTrue(a.events.all {it.loanId==a.id})
    }
    @Test fun `pending collection reversal blocks loan closure`() {
        val a=disbursed()
        val b=engine.recordCollection(a,cashier,a.version,Channel.CASH,"CASH-CLOSE-009",a.outstandingPesewas,eventAt)
        val c=engine.requestReversal(b,cashier,b.version,b.collections.single().id,"Incorrect reference",eventAt)
        assertFailsWith<IllegalArgumentException>{engine.close(c,treasury,c.version,eventAt)}
    }
}
