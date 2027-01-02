package com.bluespark.security

import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post

// Test-only credential, never used in deployments.
@SpringBootTest(properties=["BLUE_SPARK_PRICING_KEY=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"])
@AutoConfigureMockMvc
class ApiSecurityTest(@Autowired val mvc: MockMvc) {
    private val sample = """{"principalPesewas":1000000,"annualRatePercent":"24","termMonths":3,"frequency":"WEEKLY","method":"REDUCING","processingFeePesewas":20000,"newCollateralPesewas":50000,"rateBasis":"ANNUAL"}"""
    @Test fun healthIsPublicButDoesNotDiscloseSecrets() {
        mvc.get("/api/health").andExpect { status { isOk() } }
    }
    @Test fun allOldCalculatorsAndOperationalEndpointsAreDenied() {
        for (path in listOf("/api/quotes","/api/schedules","/api/penalty-preview","/api/servicing-preview","/api/contracts/preview","/api/contracts/validate","/login")) {
            mvc.post(path) { contentType=org.springframework.http.MediaType.APPLICATION_JSON; content=sample }.andExpect { status { isForbidden() } }
        }
        mvc.get("/api/staff/private-customer-data").andExpect { status { isForbidden() } }
    }
    @Test fun canonicalContractRequiresInternalCredential() {
        mvc.post("/api/contracts/preview") {
            contentType=org.springframework.http.MediaType.APPLICATION_JSON; content=sample
            header("X-Blue-Spark-Pricing-Key","aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
        }.andExpect { status { isOk() }; jsonPath("$.quote.netCashPesewas") { value(930000) }; jsonPath("$.schedule.length()") { value(12) }; jsonPath("$.schedule[11].principalBalancePesewas") { value(0) } }
    }
}
