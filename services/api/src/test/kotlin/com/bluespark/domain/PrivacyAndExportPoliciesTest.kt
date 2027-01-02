package com.bluespark.domain

import java.time.Instant
import java.time.LocalDate
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

class PrivacyAndExportPoliciesTest {
 val now=Instant.parse("2026-12-27T15:00:00Z")
 val a=UUID.randomUUID()
 val b=UUID.randomUUID()
 val officer=StaffAccess(UUID.randomUUID(),StaffRole.ORIGINATOR,true,true,setOf(a))
 val head=StaffAccess(UUID.randomUUID(),StaffRole.HEAD_OFFICE,true,true,setOf(a,b),true)
 val second=StaffAccess(UUID.randomUUID(),StaffRole.HEAD_OFFICE,true,true,setOf(a,b),true)
 val policy=ExportAccessPolicy()
 fun request(scope:ExportScope=ExportScope.CREDIT,branch:UUID?=a,
  classification:DataClassification=DataClassification.INTERNAL,requester:StaffAccess=officer)=
  ExportRequest(UUID.randomUUID(),requester.subject,scope,branch,
   "Authorized branch financial oversight",classification,
   LocalDate.parse("2026-01-01"),LocalDate.parse("2026-12-31"),now.minusSeconds(120),"xlsx")
 @Test fun branchStaffCannotExportOtherBranch(){
  val allowed=policy.authorize(request(),officer,null,null,now)
  assertTrue(allowed.approved)
  assertEquals(a,allowed.branchId)
  assertFailsWith<IllegalArgumentException>{policy.authorize(request(branch=b),officer,null,null,now)}
 }
 @Test fun entireBusinessAndPersonalExportsRequireIndependentHeadOffice(){
  val all=request(ExportScope.ENTIRE_BUSINESS,null,DataClassification.FINANCIAL,head)
  assertFailsWith<IllegalArgumentException>{policy.authorize(all,head,null,null,now)}
  assertFailsWith<IllegalArgumentException>{
   policy.authorize(all,head,head,ExportApproval(head.subject,now,all.scope),now)
  }
  val approved=policy.authorize(all,head,second,ExportApproval(second.subject,now,all.scope),now)
  assertTrue(approved.requiresIndependentReview)
  assertEquals(now.plusSeconds(600),approved.expiresAt)
  val sensitive=request(ExportScope.CREDIT,a,DataClassification.PERSONAL,head)
  assertFailsWith<IllegalArgumentException>{policy.authorize(sensitive,head,null,null,now)}
 }
 @Test fun unauthorizedOrExpiredStaffCannotExport(){
  assertFailsWith<IllegalArgumentException>{
   policy.authorize(request(),officer.copy(active=false),null,null,now)
  }
  assertFailsWith<IllegalArgumentException>{
   policy.authorize(request(),officer.copy(mfaVerified=false),null,null,now)
  }
  assertFailsWith<IllegalArgumentException>{
   policy.authorize(request(),officer,null,null,now.plusSeconds(13*3600))
  }
 }
 @Test fun customerAccountCannotLeakAcrossCustomers(){
  val c=UUID.randomUUID()
  val session=CustomerSession(c,now.minusSeconds(60),now.plusSeconds(1800))
  val view=CustomerLoanView(c,UUID.randomUUID(),1_000_000,1_060_000,250_000,500_000)
  val statement=CustomerStatementPolicy().present(session,view,now)
  assertEquals(810_000L,statement.outstandingPesewas)
  assertEquals(250_000L,statement.receivedPesewas)
  assertFailsWith<IllegalArgumentException>{
   CustomerStatementPolicy().present(session,view.copy(customerId=UUID.randomUUID()),now)
  }
  assertFailsWith<IllegalArgumentException>{
   CustomerStatementPolicy().present(session.copy(revoked=true),view,now)
  }
  assertFailsWith<IllegalArgumentException>{
   CustomerStatementPolicy().present(session.copy(expiresAt=now.minusSeconds(1)),view,now)
  }
  assertFailsWith<IllegalArgumentException>{
   CustomerStatementPolicy().present(session,view.copy(pendingChequesPesewas=810_001),now)
  }
 }
}
