package com.bluespark.security

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.core.env.Environment
import org.springframework.http.HttpMethod
import org.springframework.security.config.annotation.web.builders.HttpSecurity
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity
import org.springframework.security.config.http.SessionCreationPolicy
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator
import org.springframework.security.oauth2.jwt.JwtDecoder
import org.springframework.security.oauth2.jwt.JwtValidators
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder
import org.springframework.security.web.SecurityFilterChain

/**
 * This profile will fail application startup if company OIDC issuer/audience are missing.
 * No staff/financial mutation endpoints are enabled by this configuration alone.
 */
@Configuration
@EnableWebSecurity
@ConditionalOnProperty(prefix="blue-spark.operations",name=["enabled"],havingValue="true")
class OperationalApiSecurity(private val env: Environment) {
    @Bean
    fun staffJwtDecoder(): JwtDecoder {
        val issuer=env.getProperty("BLUE_SPARK_OIDC_ISSUER")?.trim().orEmpty()
        val audience=env.getProperty("BLUE_SPARK_OIDC_AUDIENCE")?.trim().orEmpty()
        require(issuer.startsWith("https://") && issuer.length > 14 &&
                audience.length in 10..200) {
            "Company-owned OIDC issuer and Blue Spark audience must be configured before operational access"
        }
        val decoder=NimbusJwtDecoder.withIssuerLocation(issuer).build()
        decoder.setJwtValidator(DelegatingOAuth2TokenValidator(
            JwtValidators.createDefaultWithIssuer(issuer),
            StaffJwtRequirements(issuer,audience)
        ))
        return decoder
    }
    @Bean
    fun operationsSecurityChain(http: HttpSecurity): SecurityFilterChain {
        http.csrf{it.disable()}
            .httpBasic{it.disable()}
            .formLogin{it.disable()}
            .logout{it.disable()}
            .sessionManagement{it.sessionCreationPolicy(SessionCreationPolicy.STATELESS)}
            .authorizeHttpRequests{auth->
                auth.requestMatchers(HttpMethod.GET,"/api/health").permitAll()
                auth.requestMatchers(HttpMethod.POST,"/api/quotes","/api/schedules","/api/penalty-preview").permitAll()
                auth.requestMatchers("/api/staff/**").authenticated()
                auth.anyRequest().denyAll()
            }.oauth2ResourceServer{it.jwt{}}
        return http.build()
    }
}
