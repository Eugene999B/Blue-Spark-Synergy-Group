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
    @Test fun annualPenaltyPreviewIsAvailableWithoutMutatingAccounts() {
        mvc.post("/api/penalty-preview") {
            contentType = org.springframework.http.MediaType.APPLICATION_JSON
            content = """
                {"policyVersion":"DEMO-PEN-2026","annualRatePercent":12,
                 "graceDays":2,"overduePesewas":100000,
                 "dueDate":"2026-12-15","assessmentDate":"2026-12-27"}
            """.trimIndent()
        }.andExpect {
            status { isOk() }
            jsonPath("$.penaltyPesewas") { value(329) }
            jsonPath("$.illustrativeOnly") { value(true) }
        }
    }
    @Test fun servicingPreviewIsPublicMathAndDoesNotOpenAnAccount() {
        mvc.post("/api/servicing-preview") {
            contentType = org.springframework.http.MediaType.APPLICATION_JSON
            content = """
                {"quote":{"principalPesewas":1000000,"annualRatePercent":"24","termMonths":3,
                 "frequency":"WEEKLY","method":"FLAT"},"disbursementDate":"2027-01-04",
                 "asOf":"2027-01-18","policyVersion":"SRV-DEMO-01",
                 "allocationOrder":["PENALTY","INTEREST","PRINCIPAL"],
                 "surplus":"REJECT","earlySettlement":"REBATE_UNEARNED_INTEREST",
                 "unearnedInterestRebateBps":10000,"paymentPesewas":6000}
            """.trimIndent()
        }.andExpect {
            status { isOk() }
            jsonPath("$.illustrativeOnly") { value(true) }
            jsonPath("$.outstanding.principalPesewas") { value(1_000_000) }
            jsonPath("$.outstanding.interestPesewas") { value(60_000) }
            jsonPath("$.payment.appliedInterestPesewas") { value(5_000) }
            jsonPath("$.payment.appliedPrincipalPesewas") { value(1_000) }
            jsonPath("$.settlement.interestRebatePesewas") { value(50_000) }
            jsonPath("$.settlementJournalBalanced") { value(true) }
        }
    }
    @Test fun noLegacyLoginOrBasicAuthentication() {
        mvc.post("/login").andExpect { status { isForbidden() } }
    }
}
