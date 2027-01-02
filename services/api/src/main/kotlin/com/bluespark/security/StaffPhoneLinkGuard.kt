package com.bluespark.security

import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.core.env.Environment
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.core.context.SecurityContextHolder
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken
import org.springframework.transaction.support.TransactionTemplate
import org.springframework.web.filter.OncePerRequestFilter
import java.util.Base64
import java.util.UUID

/** When phone identity is enabled, even direct API requests must pass the current phone link.
 * Do not expose this filter as a servlet bean; only install after bearer JWT authentication.
 */
class StaffPhoneLinkGuard(private val jdbc:JdbcTemplate,private val transactions:TransactionTemplate,env:Environment):OncePerRequestFilter(){
 private val phones=CustomerPhoneProtection(Base64.getDecoder().decode(env.getRequiredProperty("BLUE_SPARK_CUSTOMER_ENCRYPTION_KEY")),Base64.getDecoder().decode(env.getRequiredProperty("BLUE_SPARK_CUSTOMER_LOOKUP_KEY")))
 override fun shouldNotFilter(request:HttpServletRequest)=!request.servletPath.startsWith("/api/staff/")
 override fun doFilterInternal(request:HttpServletRequest,response:HttpServletResponse,chain:FilterChain){
  val jwt=(SecurityContextHolder.getContext().authentication as? JwtAuthenticationToken)?.token
  if(jwt==null){response.sendError(401);return}
  val allowed=try{
   val phone=jwt.getClaimAsString("phone_number") ?: throw IllegalArgumentException()
   if(jwt.claims["phone_number_verified"]!=true)false else{
    val digest=phones.protect(phone,UUID(0,0),"customer").lookupDigest
    transactions.execute{
     jdbc.queryForObject("SELECT set_config('bs.actor_subject', ?, true)",String::class.java,jwt.subject)
     (jdbc.queryForObject("SELECT count(*) FROM blue_spark.staff_phone_session(?)",Long::class.java,digest)?:0L)>0
    }==true
   }
  }catch(e:Exception){false}
  if(!allowed){response.sendError(403);return}
  chain.doFilter(request,response)
 }
}
