package com.bluespark.api

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.http.CacheControl
import org.springframework.http.ResponseEntity
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.RowMapper
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.transaction.support.TransactionTemplate
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import java.time.Instant
import java.util.UUID

data class StaffCustomerSummary(
 val id:UUID,val branchId:UUID,val reference:String,val fullName:String,
 val businessType:String,val createdAt:Instant
)
/**
 * READ-ONLY real database API. DISABLED unless operations.enabled=true AND
 * trusted company OIDC/JWT + dedicated RLS PostgreSQL credentials are configured.
 * No phone ciphertext, HMACs, identity documents or login challenges are exposed.
 */
@RestController
@RequestMapping("/api/staff/customers")
@ConditionalOnProperty(prefix="blue-spark.operations",name=["enabled"],havingValue="true")
class StaffCustomerReadController(
 private val jdbc:JdbcTemplate,
 private val transactions:TransactionTemplate
){
 @GetMapping
 fun list(@AuthenticationPrincipal principal:Jwt,
          @RequestParam branchId:UUID,@RequestParam(defaultValue="25") limit:Int):ResponseEntity<List<StaffCustomerSummary>>{
  require(limit in 1..100){"Customer list page size must be 1–100"}
  // Transaction-local setting prevents connection-pool tenant identity leakage.
  val data=transactions.execute {
   jdbc.queryForObject(
    "SELECT set_config('bs.actor_subject', ?, true)",String::class.java,principal.subject
   )
   jdbc.query(
    """SELECT id,branch_id,reference,full_name,business_type,created_at
         FROM blue_spark.customers WHERE branch_id=? ORDER BY created_at DESC LIMIT ?""",
    RowMapper<StaffCustomerSummary>{rs,_->
      StaffCustomerSummary(
        rs.getObject("id",UUID::class.java),rs.getObject("branch_id",UUID::class.java),
        rs.getString("reference"),rs.getString("full_name"),rs.getString("business_type"),
        rs.getTimestamp("created_at").toInstant()
      )
    },branchId,limit
   )
  }?: emptyList()
  return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(data)
 }
}
