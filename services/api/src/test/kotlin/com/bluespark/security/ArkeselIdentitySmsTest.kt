package com.bluespark.security

import com.fasterxml.jackson.databind.ObjectMapper
import kotlin.test.*

class ArkeselIdentitySmsTest{
 @Test fun `allows verification messages only and correct recipient payload`(){
  val json=ObjectMapper()
  val client=ArkeselIdentitySms("test-key-not-live","BlueSpark",json)
  val body=json.readTree(client.payload("+233240000000","123456","recovery"))
  assertEquals("BlueSpark",body.path("sender").asText())
  assertEquals("+233240000000",body.path("recipients").get(0).asText())
  assertTrue(body.path("message").asText().contains("password reset"))
  assertFailsWith<IllegalArgumentException>{client.payload("+233240000000","123456","login")}
  assertFailsWith<IllegalArgumentException>{client.payload("+233240000000","123","activation")}
 }
}
