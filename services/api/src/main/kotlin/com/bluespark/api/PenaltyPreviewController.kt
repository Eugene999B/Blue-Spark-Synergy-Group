package com.bluespark.api

import com.bluespark.domain.OverdueComponent
import com.bluespark.domain.PenaltyEngine
import com.bluespark.domain.PenaltyPolicy
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import java.math.BigDecimal
import java.time.LocalDate

data class PenaltyPreviewRequest(
    val policyVersion: String,
    val annualRatePercent: BigDecimal,
    val graceDays: Int,
    val overduePesewas: Long,
    val dueDate: LocalDate,
    val assessmentDate: LocalDate
)
data class PenaltyPreviewResponse(
    val policyVersion: String,
    val annualRatePercent: BigDecimal,
    val overduePesewas: Long,
    val graceDays: Int,
    val dueDate: LocalDate,
    val assessmentDate: LocalDate,
    val penaltyPesewas: Long,
    val illustrativeOnly: Boolean = true,
    val warning: String = "This annual-rate demonstration is not a saved or approved lending policy."
)
@RestController
@RequestMapping("/api")
class PenaltyPreviewController {
    private val engine=PenaltyEngine()

    /** A pure calculator; cannot change a customer's contractual penalty policy. */
    @PostMapping("/penalty-preview")
    fun calculate(@RequestBody input: PenaltyPreviewRequest): PenaltyPreviewResponse {
        require(input.overduePesewas in 0..1_000_000_000L) { "Overdue amount outside demo range" }
        require(input.assessmentDate.year in 2000..2100 && input.dueDate.year in 2000..2100)
        val policy=PenaltyPolicy(input.policyVersion,input.annualRatePercent,input.graceDays)
        val result=engine.assess(policy,listOf(OverdueComponent(input.overduePesewas,input.dueDate)),input.assessmentDate)
        return PenaltyPreviewResponse(policy.version,policy.annualRatePercent,input.overduePesewas,
            policy.graceDays,input.dueDate,input.assessmentDate,result.totalPesewas)
    }
}
