package com.bluespark.security

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.core.env.Environment
import org.springframework.core.annotation.Order
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.transaction.support.TransactionTemplate
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter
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
class OperationalApiSecurity(private val env: Environment,private val jdbc:JdbcTemplate,private val transactions:TransactionTemplate) {
    @Bean
    fun staffJwtDecoder(): JwtDecoder {
        val issuer=env.getProperty("BLUE_SPARK_OIDC_ISSUER")?.trim().orEmpty()
        val audience=env.getProperty("BLUE_SPARK_OIDC_AUDIENCE")?.trim().orEmpty()
        require(issuer.startsWith("https://") && issuer.length > 14 &&
                audience.length in 10..200) {
            "Company-owned OIDC issuer and Blue Spark audience must be configured before operational access"
        }
        val decoder=NimbusJwtDecoder.withIssuerLocation(issuer).build()
        if(env.getProperty("blue-spark.operations.phone-identity-enabled",Boolean::class.java,false)){
            val customerAudience=env.getRequiredProperty("BLUE_SPARK_CUSTOMER_OIDC_AUDIENCE")
            require(customerAudience!=audience)
            decoder.setJwtValidator(DelegatingOAuth2TokenValidator(
                JwtValidators.createDefaultWithIssuer(issuer),StaffJwtRequirements(issuer,audience),
                PhoneIdentityJwt(issuer,audience,customerAudience)
            ))
        }else decoder.setJwtValidator(DelegatingOAuth2TokenValidator(
            JwtValidators.createDefaultWithIssuer(issuer), StaffJwtRequirements(issuer,audience)
        ))
        return decoder
    }
    @Bean
    @Order(2)
    fun operationsSecurityChain(http: HttpSecurity): SecurityFilterChain {
        http.csrf{it.disable()}
            .httpBasic{it.disable()}
            .formLogin{it.disable()}
            .logout{it.disable()}
            .sessionManagement{it.sessionCreationPolicy(SessionCreationPolicy.STATELESS)}
            .authorizeHttpRequests{auth->
                auth.requestMatchers(HttpMethod.GET,"/api/health").permitAll()
                if(env.getProperty("blue-spark.operations.phone-identity-enabled",Boolean::class.java,false) && env.getProperty("blue-spark.safety.sms-enabled",Boolean::class.java,false)) auth.requestMatchers(HttpMethod.POST,"/api/internal/identity/sms").permitAll()
                auth.requestMatchers(HttpMethod.POST,"/api/quotes","/api/schedules","/api/penalty-preview").permitAll()
                auth.requestMatchers("/api/staff/**").authenticated()
                auth.anyRequest().denyAll()
            }.oauth2ResourceServer{it.jwt{}}
        if(env.getProperty("blue-spark.operations.phone-identity-enabled",Boolean::class.java,false))
            http.addFilterAfter(StaffPhoneLinkGuard(jdbc,transactions,env),BearerTokenAuthenticationFilter::class.java)
        return http.build()
    }
}
