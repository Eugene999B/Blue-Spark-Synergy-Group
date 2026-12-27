package com.bluespark.domain

import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

/** Pure policy. Production calls MUST obtain actor roles/grants from the database,
 * not from client requests or editable JWT claims.
 */
enum class DataClassification { INTERNAL, FINANCIAL, PERSONAL, HIGHLY_SENSITIVE }
enum class ExportScope { BOARD, CREDIT, TREASURY, COMPLIANCE, ENTIRE_BUSINESS }
data class StaffAccess(
 val subject:UUID,val role:StaffRole,val active:Boolean,val mfaVerified:Boolean,
 val permittedBranches:Set<UUID>,val allowedCompanyWide:Boolean=false
)
data class ExportRequest(
 val id:UUID,val requesterId:UUID,val scope:ExportScope,val branchId:UUID?,
 val purpose:String,val classification:DataClassification,
 val from:LocalDate,val through:LocalDate,
 val createdAt:Instant,val requestedFormat:String
)
data class ExportApproval(val approverId:UUID,val approvedAt:Instant,val scope:ExportScope)
data class ExportDecision(
 val approved:Boolean,val requiresIndependentReview:Boolean,
 val expiresAt:Instant,val scope:ExportScope,val branchId:UUID?
)
/**
 * Data exports are never anonymous or unscoped. Whole-company and KYC exports
 * require independent Head Office approval; auditors get read-only audit extracts.
 */
class ExportAccessPolicy {
 fun authorize(request:ExportRequest,staff:StaffAccess,reviewer:StaffAccess?,
               approval:ExportApproval?,at:Instant):ExportDecision {
  require(staff.active&&staff.mfaVerified&&staff.subject==request.requesterId){"Authorized staff MFA required"}
  require(!at.isBefore(request.createdAt)&&at.isBefore(request.createdAt.plus(Duration.ofHours(12)))) {
   "Export request expired"
  }
  require(request.purpose.trim().length in 10..300){"Written business purpose required"}
  require(request.requestedFormat in setOf("xlsx","pdf","docx","csv","zip")){"Unsupported export format"}
  require(!request.from.isAfter(request.through) &&
   !request.through.isAfter(request.from.plusYears(10))){"Export reporting window invalid"}
  require(request.scope!=ExportScope.ENTIRE_BUSINESS||request.branchId==null){"Whole-business archives must declare global scope"}
  require(request.scope==ExportScope.ENTIRE_BUSINESS||request.branchId!=null){"Individual exports must identify a branch"}
  if(request.branchId!=null)
   require(request.branchId in staff.permittedBranches||staff.allowedCompanyWide){"Export outside assigned branch"}
  if(request.scope==ExportScope.COMPLIANCE)
   require(staff.role in setOf(StaffRole.HEAD_OFFICE,StaffRole.AUDITOR)){"Compliance evidence is restricted"}
  if(request.scope==ExportScope.TREASURY)
   require(staff.role in setOf(StaffRole.HEAD_OFFICE,StaffRole.TREASURY,StaffRole.AUDITOR)){"Treasury report restricted"}
  val restricted=request.scope==ExportScope.ENTIRE_BUSINESS||
   request.classification in setOf(DataClassification.PERSONAL,DataClassification.HIGHLY_SENSITIVE)
  if(restricted){
   require(staff.role==StaffRole.HEAD_OFFICE && staff.allowedCompanyWide){"Sensitive company exports require Head Office access"}
   require(reviewer!=null&&approval!=null){"Independent approval required"}
   require(reviewer.subject!=staff.subject && reviewer.active && reviewer.mfaVerified &&
    reviewer.role==StaffRole.HEAD_OFFICE && reviewer.allowedCompanyWide){"Independent Head Office reviewer required"}
   require(approval.approverId==reviewer.subject&&approval.scope==request.scope&&
    !approval.approvedAt.isBefore(request.createdAt)&&!approval.approvedAt.isAfter(at)){"Valid review evidence required"}
  }
  return ExportDecision(true,restricted,at.plus(Duration.ofMinutes(10)),request.scope,request.branchId)
 }
}
/** A customer can only see their own account after a separate successful OTP session.
 * Phone numbers and externally supplied account IDs cannot authorize record reads.
 */
data class CustomerSession(val customerId:UUID,val verifiedAt:Instant,val expiresAt:Instant,
 val revoked:Boolean=false)
data class CustomerLoanView(val customerId:UUID,val loanId:UUID,val principalPesewas:Long,
 val contractedPesewas:Long,val postedPaymentsPesewas:Long,val pendingChequesPesewas:Long)
data class CustomerStatement(
 val loanId:UUID,val principalPesewas:Long,val contractedRepaymentPesewas:Long,
 val receivedPesewas:Long,val outstandingPesewas:Long,val pendingChequesPesewas:Long,
 val exampleOnly:Boolean=false
)
class CustomerStatementPolicy {
 fun present(session:CustomerSession,loan:CustomerLoanView,now:Instant):CustomerStatement{
  require(!session.revoked&&session.verifiedAt<=now&&now<session.expiresAt &&
   !session.expiresAt.isAfter(session.verifiedAt.plus(Duration.ofHours(1)))){"Customer verification required"}
  require(session.customerId==loan.customerId){"Account owner mismatch"}
  require(loan.principalPesewas>0 && loan.contractedPesewas>=loan.principalPesewas)
  require(loan.postedPaymentsPesewas in 0..loan.contractedPesewas)
  require(loan.pendingChequesPesewas>=0&&loan.pendingChequesPesewas<=
   loan.contractedPesewas-loan.postedPaymentsPesewas){"Pending cheques cannot overpay the account"}
  return CustomerStatement(loan.loanId,loan.principalPesewas,loan.contractedPesewas,
   loan.postedPaymentsPesewas,Math.subtractExact(loan.contractedPesewas,loan.postedPaymentsPesewas),
   loan.pendingChequesPesewas)
 }
}
