package com.bluespark.api

import com.bluespark.security.CustomerPhoneProtection
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.core.env.Environment
import org.springframework.dao.DataAccessException
import org.springframework.http.CacheControl
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.transaction.support.TransactionTemplate
import org.springframework.web.bind.annotation.*
import org.springframework.web.server.ResponseStatusException
import java.sql.SQLException
import java.util.Base64
import java.util.UUID

data class RegisterCustomerRequest(val requestId:UUID,val branchId:UUID,val fullName:String,val businessType:String,val phone:String)
data class RegisterGuarantorRequest(val requestId:UUID,val branchId:UUID,val customerId:UUID,val fullName:String,val relationship:String,val phone:String)
data class RegistrationReceipt(val id:UUID,val status:String="REGISTERED_UNVERIFIED")

/** Disabled by default; requires explicit write opt-in, OIDC/MFA, reviewed migration, and independent keys. */
@RestController
@RequestMapping("/api/staff")
@ConditionalOnProperty(prefix="blue-spark.operations",name=["enabled","customer-registration-enabled"],havingValue="true")
class StaffRegistrationController(private val jdbc:JdbcTemplate,private val transactions:TransactionTemplate,env:Environment){
 private val phones=CustomerPhoneProtection(
  Base64.getDecoder().decode(env.getRequiredProperty("BLUE_SPARK_CUSTOMER_ENCRYPTION_KEY")),
  Base64.getDecoder().decode(env.getRequiredProperty("BLUE_SPARK_CUSTOMER_LOOKUP_KEY"))
 )
 private fun clean(value:String,min:Int,max:Int):String{
  val result=value.trim()
  if(result.length !in min..max || result.any{it.isISOControl()}) throw ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid registration details")
  return result
 }
 private fun execute(principal:Jwt,write:()->UUID):ResponseEntity<RegistrationReceipt>{
  val id=try{
   transactions.execute{
    jdbc.queryForObject("SELECT set_config('bs.actor_subject', ?, true)",String::class.java,principal.subject)
    write()
   } ?: throw ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,"Registration unavailable")
  }catch(e:DataAccessException){
   val state=generateSequence<Throwable>(e){it.cause}.filterIsInstance<SQLException>().firstOrNull()?.sqlState
   throw when(state){
    "42501"->ResponseStatusException(HttpStatus.FORBIDDEN,"Registration not authorized")
    "23505"->ResponseStatusException(HttpStatus.CONFLICT,"Duplicate registration or request")
    "22023","23514"->ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid registration details")
    else->ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Registration unavailable")
   }
  }
  return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).body(RegistrationReceipt(id))
 }
 @PostMapping("/customers",consumes=["application/json"])
 fun customer(@AuthenticationPrincipal principal:Jwt,@RequestBody input:RegisterCustomerRequest):ResponseEntity<RegistrationReceipt>{
  val name=clean(input.fullName,3,180);val kind=clean(input.businessType,3,100)
  val phone=try{phones.protect(input.phone,input.branchId,"customer")}catch(e:IllegalArgumentException){throw ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid mobile number")}
  return execute(principal){
   jdbc.queryForObject("SELECT blue_spark.register_customer(?,?,?,?,?,?)",UUID::class.java,
    input.branchId,name,kind,phone.ciphertext,phone.lookupDigest,input.requestId)!!
  }
 }
 @PostMapping("/guarantors",consumes=["application/json"])
 fun guarantor(@AuthenticationPrincipal principal:Jwt,@RequestBody input:RegisterGuarantorRequest):ResponseEntity<RegistrationReceipt>{
  val name=clean(input.fullName,3,180);val relation=clean(input.relationship,2,100)
  val phone=try{phones.protect(input.phone,input.branchId,"guarantor")}catch(e:IllegalArgumentException){throw ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid mobile number")}
  return execute(principal){
   jdbc.queryForObject("SELECT blue_spark.register_guarantor(?,?,?,?,?,?,?)",UUID::class.java,
    input.branchId,input.customerId,name,relation,phone.ciphertext,phone.lookupDigest,input.requestId)!!
  }
 }
}
