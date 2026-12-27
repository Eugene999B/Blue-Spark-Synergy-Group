package com.bluespark.security
import org.springframework.security.oauth2.jwt.Jwt
import java.time.Instant
import kotlin.test.*
class PhoneIdentityJwtTest{
 private val issuer="https://id.example.invalid"
 private val validator=PhoneIdentityJwt(issuer,"customer-api")
 private fun token(audience:String="customer-api",verified:Boolean=true,phone:String="+233240000000",iss:String=issuer,amr:List<String> = listOf("pwd"))=Jwt.withTokenValue("test")
  .header("alg","RS256").issuer(iss).subject("customer-1").audience(listOf(audience)).issuedAt(Instant.now()).expiresAt(Instant.now().plusSeconds(60))
  .claim("amr",amr).claim("phone_number",phone).claim("phone_number_verified",verified).build()
 @Test fun `only verified phone and distinct audience accepted`(){
  assertFalse(validator.validate(token()).hasErrors())
  assertTrue(validator.validate(token(audience="staff-api")).hasErrors())
  assertTrue(validator.validate(token(verified=false)).hasErrors())
  assertTrue(validator.validate(token(amr=listOf("sms"))).hasErrors())
  assertTrue(validator.validate(token(phone="0240000000")).hasErrors())
  assertTrue(validator.validate(token(iss="https://wrong.example.invalid")).hasErrors())
 }
}
