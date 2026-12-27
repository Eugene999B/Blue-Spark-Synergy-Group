package com.bluespark.api

import com.bluespark.security.ArkeselIdentitySms
import com.bluespark.security.CallbackSignaturePolicy
import com.bluespark.security.CustomerPhoneProtection
import com.fasterxml.jackson.databind.ObjectMapper
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression
import org.springframework.core.env.Environment
import org.springframework.http.CacheControl
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.transaction.support.TransactionTemplate
import org.springframework.web.bind.annotation.*
import java.time.Instant
import java.util.Base64
import java.util.HexFormat
import java.util.UUID

data class IdentitySmsRequest(val requestId:UUID,val audience:String,val purpose:String,val phone:String,val code:String)

/** Only the company identity provider may invoke this hook. No browser/user-triggered sending.
 * HMAC authenticates the exact request bytes; DB reservation makes replay, cooldown and budget checks atomic.
 * Provider owns OTP generation, expiry, attempts and completion of recovery, not this sender.
 */
@RestController
@ConditionalOnExpression("\${blue-spark.operations.enabled:false} and \${blue-spark.operations.phone-identity-enabled:false} and \${blue-spark.safety.sms-enabled:false}")
class IdentitySmsHookController(private val jdbc:JdbcTemplate,private val transactions:TransactionTemplate,private val json:ObjectMapper,env:Environment){
 private val signature=CallbackSignaturePolicy(Base64.getDecoder().decode(env.getRequiredProperty("BLUE_SPARK_IDENTITY_SMS_HOOK_KEY")))
 private val phones=CustomerPhoneProtection(Base64.getDecoder().decode(env.getRequiredProperty("BLUE_SPARK_CUSTOMER_ENCRYPTION_KEY")),Base64.getDecoder().decode(env.getRequiredProperty("BLUE_SPARK_CUSTOMER_LOOKUP_KEY")))
 private val sender=ArkeselIdentitySms(env.getRequiredProperty("BLUE_SPARK_ARKESEL_API_KEY"),env.getRequiredProperty("BLUE_SPARK_ARKESEL_SENDER_ID"),json)
 private fun response(status:HttpStatus)=ResponseEntity.status(status).cacheControl(CacheControl.noStore()).build<Void>()
 @PostMapping("/api/internal/identity/sms",consumes=["application/json"])
 fun send(@RequestHeader("X-BS-Timestamp") timestamp:String,@RequestHeader("X-BS-Signature") hmac:String,@RequestBody raw:ByteArray):ResponseEntity<Void>{
  if(raw.size>1024||timestamp.length>20||!hmac.matches(Regex("[0-9a-fA-F]{64}")))return response(HttpStatus.BAD_REQUEST)
  val verified=try{signature.verify(Instant.now(),timestamp.toLong(),raw,HexFormat.of().parseHex(hmac))}catch(e:Exception){false}
  if(!verified)return response(HttpStatus.FORBIDDEN)
  val input=try{json.readValue(raw,IdentitySmsRequest::class.java)}catch(e:Exception){return response(HttpStatus.BAD_REQUEST)}
  if(input.audience !in setOf("staff","customer")||input.purpose !in setOf("activation","recovery")||!input.code.matches(Regex("[0-9]{6}")))return response(HttpStatus.BAD_REQUEST)
  val phone=try{phones.normalize(input.phone)}catch(e:IllegalArgumentException){return response(HttpStatus.BAD_REQUEST)}
  val digest=phones.protect(phone,UUID(0,0),"customer").lookupDigest
  val reserved=try{transactions.execute{jdbc.queryForObject("SELECT blue_spark.reserve_identity_sms(?,?,?,?)",Boolean::class.java,input.requestId,digest,input.audience,input.purpose)}==true}catch(e:Exception){return response(HttpStatus.SERVICE_UNAVAILABLE)}
  // No existing account status is returned to an untrusted browser. The trusted IdP must use non-enumerating UX.
  if(!reserved)return response(HttpStatus.TOO_MANY_REQUESTS)
  return response(if(sender.send(phone,input.code,input.purpose))HttpStatus.ACCEPTED else HttpStatus.SERVICE_UNAVAILABLE)
 }
}
