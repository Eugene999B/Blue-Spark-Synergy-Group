package com.bluespark.security

import org.springframework.security.oauth2.jwt.Jwt
import java.time.Instant
import kotlin.test.Test
import kotlin.test.assertTrue

class StaffJwtRequirementsTest {
    private val issuer="https://login.bluespark.example.invalid"
    private val audience="blue-spark-operations"
    private val validator=StaffJwtRequirements(issuer,audience)
    private val now=Instant.parse("2026-12-27T15:30:00Z")
    private fun token(issuerClaim:String=issuer,audienceClaim:String=audience,
      amr:List<String> = listOf("pwd","mfa"),subject:String="staff-001")=
      Jwt.withTokenValue("illustrative-token-only")
        .header("alg","RS256")
        .claim("iss",issuerClaim)
        .claim("aud",listOf(audienceClaim))
        .claim("sub",subject)
        .claim("amr",amr)
        .issuedAt(now.minusSeconds(30))
        .expiresAt(now.plusSeconds(300))
        .build()
    @Test fun tokenNeedsExpectedIssuerAndAudienceAndMfa(){
      assertTrue(validator.validate(token()).hasErrors().not())
      assertTrue(validator.validate(token(issuerClaim="https://attacker.invalid")).hasErrors())
      assertTrue(validator.validate(token(audienceClaim="attacker-api")).hasErrors())
      assertTrue(validator.validate(token(amr=listOf("pwd"))).hasErrors())
      assertTrue(validator.validate(token(amr=listOf("sms"))).hasErrors())
      assertTrue(validator.validate(token(amr=listOf("webauthn"))).hasErrors().not())
      assertTrue(validator.validate(token(subject="")).hasErrors())
    }
}
