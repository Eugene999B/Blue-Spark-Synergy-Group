package com.bluespark.security

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.http.HttpMethod
import org.springframework.security.config.Customizer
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
class ApiSecurity {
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
                auth.requestMatchers(HttpMethod.POST, "/api/quotes", "/api/schedules", "/api/penalty-preview", "/api/servicing-preview").permitAll()
                auth.anyRequest().denyAll()
            }
        return http.build()
    }
}
