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

    /** A publicly accessible *illustrative* quote. No real money operations or records exist. */
    @PostMapping("/quotes")
    fun quote(@RequestBody request: QuoteRequest) = quotes.calculate(request)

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
