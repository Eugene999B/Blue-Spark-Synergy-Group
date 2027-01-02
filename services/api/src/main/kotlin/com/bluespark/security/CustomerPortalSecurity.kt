package com.bluespark.security

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.core.annotation.Order
import org.springframework.core.env.Environment
import org.springframework.http.HttpMethod
import org.springframework.security.config.annotation.web.builders.HttpSecurity
import org.springframework.security.config.http.SessionCreationPolicy
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator
import org.springframework.security.oauth2.jwt.JwtValidators
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder
import org.springframework.security.web.SecurityFilterChain

@Configuration
@ConditionalOnProperty(prefix="blue-spark.operations",name=["enabled","phone-identity-enabled"],havingValue="true")
class CustomerPortalSecurity(private val env:Environment){
 @Bean @Order(1)
 fun customerSecurityChain(http:HttpSecurity):SecurityFilterChain{
  val issuer=env.getRequiredProperty("BLUE_SPARK_CUSTOMER_OIDC_ISSUER")
  val audience=env.getRequiredProperty("BLUE_SPARK_CUSTOMER_OIDC_AUDIENCE")
  require(issuer.startsWith("https://")&&audience.isNotBlank()&&audience!=env.getRequiredProperty("BLUE_SPARK_OIDC_AUDIENCE")){"Customer and staff audiences must be distinct"}
  val decoder=NimbusJwtDecoder.withIssuerLocation(issuer).build()
  decoder.setJwtValidator(DelegatingOAuth2TokenValidator(JwtValidators.createDefaultWithIssuer(issuer),PhoneIdentityJwt(issuer,audience,env.getRequiredProperty("BLUE_SPARK_OIDC_AUDIENCE"))))
  http.securityMatcher("/api/customer/**").csrf{it.disable()}.httpBasic{it.disable()}.formLogin{it.disable()}.logout{it.disable()}
   .sessionManagement{it.sessionCreationPolicy(SessionCreationPolicy.STATELESS)}
   .authorizeHttpRequests{it.requestMatchers(HttpMethod.GET,"/api/customer/session").authenticated().anyRequest().denyAll()}
   .oauth2ResourceServer{it.jwt{jwt->jwt.decoder(decoder)}}
  return http.build()
 }
}
