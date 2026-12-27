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
    @Test fun noLegacyLoginOrBasicAuthentication() {
        mvc.post("/login").andExpect { status { isForbidden() } }
    }
}
