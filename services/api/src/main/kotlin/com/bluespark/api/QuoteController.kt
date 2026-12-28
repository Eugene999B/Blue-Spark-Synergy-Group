package com.bluespark.api

import com.bluespark.finance.LoanQuoteService
import com.bluespark.finance.QuoteRequest
import com.bluespark.finance.RepaymentScheduleEngine
import java.time.LocalDate
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.*

@RestController
@RequestMapping("/api")
class QuoteController {
    private val quotes = LoanQuoteService()
    private val schedules = RepaymentScheduleEngine(quotes)

    @GetMapping("/health")
    fun health() = mapOf("status" to "ok", "mode" to "development")

    /** Legacy quote endpoints are denied by API security. No actual posting. */
    @PostMapping("/quotes")
    fun quote(@RequestBody request: QuoteRequest) = quotes.calculate(request)

    @PostMapping("/contracts/preview")
    fun contract(@RequestBody request: QuoteRequest): Map<String, Any> {
        val quote = quotes.calculate(request)
        val schedule = schedules.generate(request, LocalDate.of(2000, 1, 1))
        return mapOf("quote" to quote, "schedule" to schedule.instalments.map {
            mapOf("number" to it.number, "principalPesewas" to it.principalPesewas,
                "interestPesewas" to it.interestPesewas, "paymentPesewas" to it.paymentPesewas,
                "principalBalancePesewas" to it.principalBalancePesewas)
        })
    }

    @PostMapping("/contracts/validate")
    fun validateContract(@RequestBody requests: List<QuoteRequest>): Map<String, Int> {
        require(requests.size in 1..120) { "Invalid validation batch" }
        requests.forEach {
            val q = quotes.calculate(it)
            require(it.method != com.bluespark.finance.LoanMethod.REDUCING || java.math.BigDecimal(it.annualRatePercent).signum() == 0 || q.interestPesewas > 0) { "Reducing interest rounds to zero at this product boundary" }
            schedules.generate(it, LocalDate.of(2000, 1, 1))
        }
        return mapOf("validated" to requests.size)
    }

    @PostMapping("/schedules")
    fun schedule(@RequestBody request: DateScheduleRequest) =
        schedules.generate(request.quote, request.disbursementDate)
}

data class DateScheduleRequest(val quote: QuoteRequest, val disbursementDate: LocalDate)

@RestControllerAdvice
class ApiErrors {
    @ExceptionHandler(IllegalArgumentException::class)
    fun invalid(ex: IllegalArgumentException): ResponseEntity<Map<String, String>> =
        ResponseEntity.status(HttpStatus.BAD_REQUEST).body(mapOf("error" to (ex.message ?: "Invalid quote")))
}
