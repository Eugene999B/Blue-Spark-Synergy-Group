package com.bluespark.security

import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.time.Duration
import java.time.Instant
import java.util.UUID
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/** A provider-specific adapter must be independently reviewed before using these primitives.
 * This file neither connects to Arkesel nor sends any SMS.
 */
enum class SmsPurpose { CUSTOMER_LOGIN_OTP, STAFF_ACTIVATION, PAYMENT_RECEIPT, PAYMENT_DUE, OVERDUE_NOTICE, LOAN_APPROVAL }
data class SecureSmsIntent(
 val id:UUID,val customerOrStaffId:UUID,val destinationE164:String,val purpose:SmsPurpose,
 val body:String,val createdAt:Instant,val consent:Boolean,val idempotencyKey:UUID
)
class MessagingPolicy {
 fun validate(intent:SecureSmsIntent):SecureSmsIntent {
  require(intent.destinationE164.matches(Regex("^\\+[1-9][0-9]{7,14}$"))){"SMS destination must be E.164"}
  require(intent.body.isNotBlank() && intent.body.length<=459 && intent.body.none{it.isISOControl() && it!='\n'}) {
   "SMS content is invalid or exceeds the approved limit"
  }
  val securityOnly=intent.purpose==SmsPurpose.CUSTOMER_LOGIN_OTP||intent.purpose==SmsPurpose.STAFF_ACTIVATION
  require(securityOnly || intent.consent){"Marketing and operational notices require recorded communication consent"}
  return intent
 }
 /** For audit, tracing, delivery logs and operator screens. Never print a full phone or OTP. */
 fun redactPhone(phone:String):String {
  require(phone.matches(Regex("^\\+[1-9][0-9]{7,14}$")))
  return phone.take(4)+"••••"+phone.takeLast(2)
 }
}
/** Example HMAC verifier for a future signed callback adapter. The selected provider
 * may use a different signature algorithm: never assume this is an Arkesel protocol.
 */
class CallbackSignaturePolicy(secret:ByteArray){
 private val key=secret.copyOf()
 init{require(key.size>=32){"Webhook key must be at least 256 bits"}}
 private fun digest(timestamp:Long,body:ByteArray):ByteArray{
  val mac=Mac.getInstance("HmacSHA256")
  mac.init(SecretKeySpec(key,"HmacSHA256"))
  mac.update(timestamp.toString().toByteArray(StandardCharsets.US_ASCII))
  mac.update('\n'.code.toByte())
  return mac.doFinal(body)
 }
 fun calculateForTest(timestamp:Long,body:ByteArray):ByteArray=digest(timestamp,body)
 fun verify(now:Instant,unixSeconds:Long,body:ByteArray,signature:ByteArray):Boolean{
  if(body.size>65536||signature.size!=32)return false
  val observed=Instant.ofEpochSecond(unixSeconds)
  if(Duration.between(observed,now).abs()>Duration.ofMinutes(5))return false
  return MessageDigest.isEqual(digest(unixSeconds,body),signature)
 }
}
data class NotificationThrottle(val lastSentAt:Instant?,val sentInWindow:Int,val windowOpenedAt:Instant)
class SmsThrottlePolicy {
 fun canIssue(now:Instant,state:NotificationThrottle):Boolean{
  if(state.lastSentAt!=null&&now.isBefore(state.lastSentAt.plusSeconds(60)))return false
  if(now.isBefore(state.windowOpenedAt))return false
  return !now.isBefore(state.windowOpenedAt.plus(Duration.ofHours(1)))||state.sentInWindow<6
 }
 fun next(now:Instant,state:NotificationThrottle):NotificationThrottle{
  require(canIssue(now,state)){"Notification rate limit exceeded"}
  val fresh=!now.isBefore(state.windowOpenedAt.plus(Duration.ofHours(1)))
  return NotificationThrottle(now,if(fresh)1 else state.sentInWindow+1,
    if(fresh)now else state.windowOpenedAt)
 }
}
