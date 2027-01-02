package com.bluespark.api

import com.bluespark.security.CustomerPhoneProtection
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.core.env.Environment
import org.springframework.http.CacheControl
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.RowMapper
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.transaction.support.TransactionTemplate
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.util.Base64
import java.util.UUID

data class Assignment(val role:String,val branchId:UUID?,val branchName:String?)
data class StaffPhoneProfile(val subject:String,val id:UUID,val displayName:String,val grants:List<Assignment>,val registrationEnabled:Boolean)
data class CustomerPhoneProfile(val subject:String,val id:UUID,val reference:String,val fullName:String,val branchName:String)
private data class StaffRow(val staffId:UUID,val displayName:String,val assignment:Assignment)

/** Provider-issued verified phone + linked subject + current DB permissions. No automatic account linking. */
@RestController
@ConditionalOnProperty(prefix="blue-spark.operations",name=["enabled","phone-identity-enabled"],havingValue="true")
class PhoneSessionController(private val jdbc:JdbcTemplate,private val transactions:TransactionTemplate,private val env:Environment){
 private val protection=CustomerPhoneProtection(Base64.getDecoder().decode(env.getRequiredProperty("BLUE_SPARK_CUSTOMER_ENCRYPTION_KEY")),Base64.getDecoder().decode(env.getRequiredProperty("BLUE_SPARK_CUSTOMER_LOOKUP_KEY")))
 private fun phone(jwt:Jwt):ByteArray{
  val number=jwt.getClaimAsString("phone_number")
  if(jwt.claims["phone_number_verified"]!=true||number==null)throw ResponseStatusException(HttpStatus.FORBIDDEN)
  return try{protection.protect(number,UUID(0,0),"customer").lookupDigest}catch(e:IllegalArgumentException){throw ResponseStatusException(HttpStatus.FORBIDDEN)}
 }
 private fun bind(jwt:Jwt){jdbc.queryForObject("SELECT set_config('bs.actor_subject', ?, true)",String::class.java,jwt.subject)}
 @GetMapping("/api/staff/session")
 fun staff(@AuthenticationPrincipal jwt:Jwt):ResponseEntity<StaffPhoneProfile>{
  val digest=phone(jwt)
  val rows=transactions.execute{
   bind(jwt)
   jdbc.query("SELECT staff_id,display_name,role,branch_id,branch_name FROM blue_spark.staff_phone_session(?)",
    RowMapper<StaffRow>{r,_->StaffRow(r.getObject("staff_id",UUID::class.java),r.getString("display_name"),Assignment(r.getString("role"),r.getObject("branch_id",UUID::class.java),r.getString("branch_name")))},digest)
  }.orEmpty()
  val first=rows.firstOrNull()?:throw ResponseStatusException(HttpStatus.FORBIDDEN)
  val enabled=env.getProperty("blue-spark.operations.customer-registration-enabled",Boolean::class.java,false)
  return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(StaffPhoneProfile(jwt.subject,first.staffId,first.displayName,rows.map{it.assignment},enabled))
 }
 @GetMapping("/api/customer/session")
 fun customer(@AuthenticationPrincipal jwt:Jwt):ResponseEntity<CustomerPhoneProfile>{
  val digest=phone(jwt)
  val rows=transactions.execute{
   bind(jwt)
   jdbc.query("SELECT customer_id,reference,full_name,branch_name FROM blue_spark.customer_phone_session(?)",
    RowMapper<CustomerPhoneProfile>{r,_->CustomerPhoneProfile(jwt.subject,r.getObject("customer_id",UUID::class.java),r.getString("reference"),r.getString("full_name"),r.getString("branch_name"))},digest)
  }.orEmpty()
  val profile=rows.singleOrNull()?:throw ResponseStatusException(HttpStatus.FORBIDDEN)
  return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(profile)
 }
}
