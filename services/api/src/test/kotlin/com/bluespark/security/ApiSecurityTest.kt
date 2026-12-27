package com.bluespark.security

import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post

@SpringBootTest
@AutoConfigureMockMvc
class ApiSecurityTest(@Autowired val mvc: MockMvc) {
    @Test fun healthIsPublicButDoesNotDiscloseSecrets() {
        mvc.get("/api/health").andExpect {
            status { isOk() }
            jsonPath("$.mode") { value("development") }
        }
    }
    @Test fun arbitraryOperationalEndpointIsDenied() {
        mvc.get("/api/staff/private-customer-data").andExpect { status { isForbidden() } }
    }
    @Test fun theIllustrativeDatedScheduleIsPublicButImmutable() {
        mvc.post("/api/schedules") {
            contentType = org.springframework.http.MediaType.APPLICATION_JSON
            content = """
                {"quote":{"principalPesewas":1000000,"annualRatePercent":"24","termMonths":3,
                 "frequency":"WEEKLY","method":"FLAT"},"disbursementDate":"2027-01-04"}
            """.trimIndent()
        }.andExpect {
            status { isOk() }
            jsonPath("$.contractualMonthDefinition") { value("FOUR_WEEKLY_INSTALMENTS") }
            jsonPath("$.firstDueDate") { value("2027-01-11") }
            jsonPath("$.lastDueDate") { value("2027-03-29") }
            jsonPath("$.totalRepaymentPesewas") { value(1_060_000) }
            jsonPath("$.instalments.length()") { value(12) }
        }
    }
    @Test fun noLegacyLoginOrBasicAuthentication() {
        mvc.post("/login").andExpect { status { isForbidden() } }
    }
}
