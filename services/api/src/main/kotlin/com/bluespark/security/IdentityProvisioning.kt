package com.bluespark.security

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.security.SecureRandom
import java.time.Duration
import java.time.Instant
import java.util.Base64
import java.util.UUID
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/** Not mounted as public endpoints. Persistence, MFA, rate limits, SMS delivery and audit must precede activation. */
data class StaffInvite(val id:UUID,val subject:String,val tokenHash:ByteArray,val issuedBy:UUID,
 val expiresAt:Instant,val redeemedAt:Instant?=null)
data class IssuedStaffInvite(val invite:StaffInvite,val oneTimeToken:String)
class InvitePolicy(private val rng:SecureRandom=SecureRandom()){
 private fun digest(raw:String)=MessageDigest.getInstance("SHA-256").digest(raw.toByteArray(StandardCharsets.UTF_8))
 fun issue(subject:String,by:UUID,now:Instant):IssuedStaffInvite{
  require(subject.matches(Regex("[A-Za-z0-9@._+-]{5,180}")))
  val bytes=ByteArray(32);rng.nextBytes(bytes)
  val token=Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
  return IssuedStaffInvite(StaffInvite(UUID.randomUUID(),subject,digest(token),by,now.plus(Duration.ofMinutes(15))),token)
 }
 fun redeem(invite:StaffInvite,token:String,now:Instant):StaffInvite{
  require(invite.redeemedAt==null && now.isBefore(invite.expiresAt)){"Invitation expired or already used"}
  require(MessageDigest.isEqual(digest(token),invite.tokenHash)){"Invalid invitation"}
  return invite.copy(redeemedAt=now)
 }
}
class StrongPasswordPolicy(private val encoder:BCryptPasswordEncoder=BCryptPasswordEncoder(12)){
 fun validate(value:CharArray){
  val p=String(value)
  require(p.length in 12..128){"Minimum 12 characters required"}
  require(p.any{it.isLetter()} && p.any{it.isDigit()} && p.any{!it.isLetterOrDigit()})
  require(!p.contains("\n") && !p.contains("\r"))
  require(p.lowercase() !in setOf("12345","password123","admin12345","bluespark123"))
 }
 fun encode(value:CharArray):String{validate(value);return encoder.encode(String(value))}
 fun verify(value:CharArray,hash:String)=hash.isNotBlank()&&encoder.matches(String(value),hash)
}
data class OtpProof(val id:UUID,val subject:UUID,val codeHmac:ByteArray,val issuedAt:Instant,
 val expiresAt:Instant,val attempts:Int=0,val usedAt:Instant?=null)
data class IssuedOtp(val proof:OtpProof,val code:String)
class CustomerOtpPolicy(private val secret:ByteArray,private val rng:SecureRandom=SecureRandom()){
 init{require(secret.size>=32){"A 256-bit provider secret is mandatory"}}
 private fun sign(id:UUID,subject:UUID,code:String):ByteArray{
  val hmac=Mac.getInstance("HmacSHA256");hmac.init(SecretKeySpec(secret,"HmacSHA256"))
  return hmac.doFinal("$id:$subject:$code".toByteArray(StandardCharsets.US_ASCII))
 }
 fun issue(subject:UUID,now:Instant):IssuedOtp{
  val id=UUID.randomUUID();val code="%06d".format(rng.nextInt(1_000_000))
  return IssuedOtp(OtpProof(id,subject,sign(id,subject,code),now,now.plus(Duration.ofMinutes(5))),code)
 }
 fun failed(proof:OtpProof)=proof.copy(attempts=(proof.attempts+1).coerceAtMost(5))
 fun verify(proof:OtpProof,code:String,now:Instant):OtpProof{
  require(proof.usedAt==null && proof.attempts<5 && now>=proof.issuedAt && now<proof.expiresAt)
  require(code.matches(Regex("[0-9]{6}")))
  require(MessageDigest.isEqual(proof.codeHmac,sign(proof.id,proof.subject,code))){"OTP incorrect"}
  return proof.copy(usedAt=now)
 }
}
