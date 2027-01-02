package com.bluespark.security

import org.springframework.security.oauth2.core.OAuth2Error
import org.springframework.security.oauth2.core.OAuth2TokenValidator
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult
import org.springframework.security.oauth2.jwt.Jwt

/** Phone claims must be verified by the configured provider and present in access tokens. */
class PhoneIdentityJwt(private val issuer:String,private val audience:String,private val forbiddenAudience:String?=null):OAuth2TokenValidator<Jwt>{
 override fun validate(token:Jwt):OAuth2TokenValidatorResult {
  val phone=token.getClaimAsString("phone_number")
  val amr=token.getClaimAsStringList("amr").orEmpty()
  return if(token.issuer?.toString()==issuer && audience in token.audience && (forbiddenAudience==null||forbiddenAudience !in token.audience) && !token.subject.isNullOrBlank() &&
   amr.any{it=="pwd"||it=="password"} && token.claims["phone_number_verified"]==true && phone!=null && phone.matches(Regex("^\\+233[235][0-9]{8}$")))
   OAuth2TokenValidatorResult.success()
  else OAuth2TokenValidatorResult.failure(OAuth2Error("phone_identity_required","Verified phone and password authentication required",null))
 }
}
