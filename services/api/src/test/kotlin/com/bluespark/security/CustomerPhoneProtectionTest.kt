package com.bluespark.security

import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec
import kotlin.test.*

class CustomerPhoneProtectionTest{
 private val key=ByteArray(32){1}
 private val lookup=ByteArray(32){2}
 private val branch=UUID.randomUUID()
 private val protector=CustomerPhoneProtection(key,lookup)
 @Test fun `normalizes and encrypts with randomized nonce and consistent lookup`(){
  val a=protector.protect("024 000 0000",branch,"customer")
  val b=protector.protect("+233240000000",branch,"customer")
  assertFalse(a.ciphertext.contentEquals(b.ciphertext))
  assertContentEquals(a.lookupDigest,b.lookupDigest)
  assertEquals(32,a.lookupDigest.size)
  val cipher=Cipher.getInstance("AES/GCM/NoPadding")
  cipher.init(Cipher.DECRYPT_MODE,SecretKeySpec(key,"AES"),GCMParameterSpec(128,a.ciphertext.copyOfRange(1,13)))
  cipher.updateAAD("blue-spark-phone:v1:$branch:customer".toByteArray())
  assertEquals("+233240000000",String(cipher.doFinal(a.ciphertext.copyOfRange(13,a.ciphertext.size))))
 }
 @Test fun `rejects malformed input and shared keys`(){
  assertFailsWith<IllegalArgumentException>{protector.protect("0900invalid",branch,"customer")}
  assertFailsWith<IllegalArgumentException>{CustomerPhoneProtection(key,key)}
  assertFailsWith<IllegalArgumentException>{protector.protect("+233240000000",branch,"unknown")}
 }
}
