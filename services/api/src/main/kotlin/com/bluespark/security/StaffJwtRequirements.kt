package com.bluespark.security

import org.springframework.security.oauth2.core.OAuth2Error
import org.springframework.security.oauth2.core.OAuth2TokenValidator
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult
import org.springframework.security.oauth2.jwt.Jwt

/**
 * Staff token validation must be enabled only with a real company identity provider.
 * Client-provided roles and branch IDs are NEVER trusted for data access; they must
 * be looked up from active grants in PostgreSQL using the verified provider subject.
 */
class StaffJwtRequirements(private val expectedIssuer: String, private val expectedAudience: String) :
    OAuth2TokenValidator<Jwt> {
    override fun validate(token: Jwt): OAuth2TokenValidatorResult {
        if (token.issuer?.toString() != expectedIssuer)
            return invalid("invalid_issuer", "Staff token issuer not recognized")
        if (expectedAudience !in token.audience)
            return invalid("invalid_audience", "Staff token is not intended for Blue Spark")
        if (token.subject.isNullOrBlank())
            return invalid("invalid_subject", "Staff token has no user subject")
        val authMethods = token.getClaimAsStringList("amr") ?: emptyList()
        if (authMethods.none { it in setOf("mfa", "webauthn", "hwk", "fido", "passkey") })
            return invalid("mfa_required", "Staff multi-factor verification is mandatory")
        return OAuth2TokenValidatorResult.success()
    }
    private fun invalid(code: String, message: String): OAuth2TokenValidatorResult =
        OAuth2TokenValidatorResult.failure(OAuth2Error(code, message, null))
}
