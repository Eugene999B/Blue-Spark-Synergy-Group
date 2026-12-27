package com.bluespark.security

import java.time.Instant
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class MessagingSecurityTest {
 private val now=Instant.parse("2026-12-27T15:00:00Z")
 @Test fun transactionalSecurityCodesDoNotRequireMarketingConsentButRemindersDo(){
  val policy=MessagingPolicy()
  val base=SecureSmsIntent(UUID.randomUUID(),UUID.randomUUID(),"+233501234567",
    SmsPurpose.CUSTOMER_LOGIN_OTP,"Your one-time verification code is 123456",now,false,UUID.randomUUID())
  assertEquals(base,policy.validate(base))
  assertFailsWith<IllegalArgumentException>{policy.validate(base.copy(purpose=SmsPurpose.PAYMENT_DUE))}
  assertEquals(" +23".trim()+"••••67",policy.redactPhone(base.destinationE164))
  assertFailsWith<IllegalArgumentException>{policy.validate(base.copy(destinationE164="0501234567"))}
 }
 @Test fun webhookHmacCannotBeReplayedOrModified(){
  val verifier=CallbackSignaturePolicy(ByteArray(32){(it+22).toByte()})
  val body="""{"event":"delivered","reference":"demo-1"}""".toByteArray()
  val signature=verifier.calculateForTest(now.epochSecond,body)
  assertTrue(verifier.verify(now,now.epochSecond,body,signature))
  assertFalse(verifier.verify(now,now.epochSecond,body+"modified".toByteArray(),signature))
  assertFalse(verifier.verify(now.plusSeconds(301),now.epochSecond,body,signature))
  assertFalse(verifier.verify(now,now.epochSecond,body,ByteArray(32)))
 }
 @Test fun rateLimitNeedsMinuteSpacingAndMaximumSixPerHour(){
  val p=SmsThrottlePolicy()
  var state=NotificationThrottle(null,0,now)
  repeat(6){i->
   val whenSent=now.plusSeconds(i*70L)
   assertTrue(p.canIssue(whenSent,state))
   state=p.next(whenSent,state)
  }
  assertFalse(p.canIssue(now.plusSeconds(6*70L),state))
  assertTrue(p.canIssue(now.plusSeconds(3601),state))
 }
}
