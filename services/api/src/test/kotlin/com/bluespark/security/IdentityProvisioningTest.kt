package com.bluespark.security

import java.time.Instant
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

class IdentityProvisioningTest {
 private val now=Instant.parse("2026-12-27T15:00:00Z")
 @Test fun invitationIsRandomExpiringAndSingleUse(){
  val policy=InvitePolicy();val by=UUID.randomUUID()
  val a=policy.issue("superadmin@example.invalid",by,now)
  val b=policy.issue("superadmin@example.invalid",by,now)
  assertNotEquals(a.oneTimeToken,b.oneTimeToken)
  assertFailsWith<IllegalArgumentException>{policy.redeem(a.invite,"incorrect",now)}
  val used=policy.redeem(a.invite,a.oneTimeToken,now.plusSeconds(5))
  assertEquals(now.plusSeconds(5),used.redeemedAt)
  assertFailsWith<IllegalArgumentException>{policy.redeem(used,a.oneTimeToken,now.plusSeconds(10))}
  assertFailsWith<IllegalArgumentException>{policy.redeem(b.invite,b.oneTimeToken,now.plusSeconds(1000))}
 }
 @Test fun weakAdministratorPasswordIsRejected(){
  val p=StrongPasswordPolicy()
  for(word in listOf("12345","admin12345","password123","abc123!")){
   assertFailsWith<IllegalArgumentException>{p.encode(word.toCharArray())}
  }
  val strong="Long-Unique-Finance-Password-91!".toCharArray()
  val encoded=p.encode(strong)
  assertTrue(encoded.startsWith("$"+"2"))
  assertTrue(p.verify(strong,encoded))
  assertTrue(!p.verify("Wrong-Password-999!".toCharArray(),encoded))
 }
 @Test fun customerOtpExpiresAndCannotBeReused(){
  val p=CustomerOtpPolicy(ByteArray(32){(it+1).toByte()})
  val generated=p.issue(UUID.randomUUID(),now)
  assertTrue(generated.code.matches(Regex("[0-9]{6}")))
  assertFailsWith<IllegalArgumentException>{p.verify(generated.proof,"1234567",now)}
  val used=p.verify(generated.proof,generated.code,now.plusSeconds(8))
  assertFailsWith<IllegalArgumentException>{p.verify(used,generated.code,now.plusSeconds(12))}
  assertFailsWith<IllegalArgumentException>{p.verify(generated.proof,generated.code,now.plusSeconds(301))}
  var failed=generated.proof
  repeat(5){failed=p.failed(failed)}
  assertFailsWith<IllegalArgumentException>{p.verify(failed,generated.code,now.plusSeconds(12))}
 }
}
