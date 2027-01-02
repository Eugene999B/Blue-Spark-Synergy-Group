package com.bluespark.security

import java.nio.charset.StandardCharsets.UTF_8
import java.security.SecureRandom
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

data class ProtectedPhone(val ciphertext:ByteArray,val lookupDigest:ByteArray)

/** AES-256-GCM envelope v1: version byte, 96-bit nonce, ciphertext and authentication tag.
 * Separate HMAC key supports exact duplicate detection without exposing the number.
 * Production key rotation and key custody must be reviewed before activation.
 */
class CustomerPhoneProtection(encryptionKey:ByteArray,lookupKey:ByteArray){
 private val encryption=SecretKeySpec(encryptionKey.copyOf(),"AES")
 private val lookup=SecretKeySpec(lookupKey.copyOf(),"HmacSHA256")
 private val random=SecureRandom()
 init{require(encryptionKey.size==32 && lookupKey.size==32 && !encryptionKey.contentEquals(lookupKey)){"Two independent 256-bit customer protection keys are required"}}
 fun normalize(raw:String):String{
  require(raw.length in 9..24 && raw.all{it in '0'..'9'||it=='+'||it==' '||it=='-'}){"Invalid mobile number"}
  val clean=raw.replace(" ","").replace("-","")
  val canonical=when{
   clean.startsWith("+233")->clean
   clean.startsWith("233")->"+$clean"
   clean.startsWith("0")->"+233"+clean.drop(1)
   else->throw IllegalArgumentException("Invalid mobile number")
  }
  require(canonical.matches(Regex("^\\+233[235][0-9]{8}$"))){"Invalid Ghana mobile number"}
  return canonical
 }
 fun protect(raw:String,branch:UUID,kind:String):ProtectedPhone{
  require(kind=="customer"||kind=="guarantor")
  val phone=normalize(raw)
  val nonce=ByteArray(12).also(random::nextBytes)
  val cipher=Cipher.getInstance("AES/GCM/NoPadding")
  cipher.init(Cipher.ENCRYPT_MODE,encryption,GCMParameterSpec(128,nonce))
  cipher.updateAAD("blue-spark-phone:v1:$branch:$kind".toByteArray(UTF_8))
  val encrypted=byteArrayOf(1)+nonce+cipher.doFinal(phone.toByteArray(UTF_8))
  val mac=Mac.getInstance("HmacSHA256")
  mac.init(lookup)
  val digest=mac.doFinal("blue-spark-phone:v1:$phone".toByteArray(UTF_8))
  return ProtectedPhone(encrypted,digest)
 }
}
