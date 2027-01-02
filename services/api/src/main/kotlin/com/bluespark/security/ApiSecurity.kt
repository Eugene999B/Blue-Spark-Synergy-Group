package com.bluespark.security

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.http.HttpMethod
import java.security.MessageDigest
import org.springframework.beans.factory.annotation.Value
import org.springframework.security.authorization.AuthorizationDecision
import org.springframework.security.config.annotation.web.builders.HttpSecurity
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity
import org.springframework.security.config.http.SessionCreationPolicy
import org.springframework.security.web.SecurityFilterChain

/**
 * Fail closed. This API exposes only stateless and illustrative quotes and health.
 * The operational API is NOT mounted until verified SSO/MFA and JWT mapping are configured.
 * No login, cookie session or unrestricted staff endpoint exists.
 */
@Configuration
@EnableWebSecurity
@ConditionalOnProperty(prefix="blue-spark.operations",name=["enabled"],havingValue="false",matchIfMissing=true)
class ApiSecurity(@Value("\${BLUE_SPARK_PRICING_KEY:}") private val pricingKey: String) {
    @Bean
    fun apiChain(http: HttpSecurity): SecurityFilterChain {
        http
            .csrf { it.disable() }  // Bearer-token API only; no session cookie authentication.
            .httpBasic { it.disable() }
            .formLogin { it.disable() }
            .logout { it.disable() }
            .sessionManagement { it.sessionCreationPolicy(SessionCreationPolicy.STATELESS) }
            .authorizeHttpRequests { auth ->
                auth.requestMatchers(HttpMethod.GET, "/api/health").permitAll()
                auth.requestMatchers(HttpMethod.POST, "/api/contracts/preview", "/api/contracts/validate").access { _, context ->
                    val expected = pricingKey
                    val provided = context.request.getHeader("X-Blue-Spark-Pricing-Key").orEmpty()
                    AuthorizationDecision(expected.matches(Regex("[a-f0-9]{64}")) &&
                        provided.matches(Regex("[a-f0-9]{64}")) &&
                        MessageDigest.isEqual(expected.toByteArray(), provided.toByteArray()))
                }
                auth.anyRequest().denyAll()
            }
        return http.build()
    }
}
