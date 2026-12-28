package com.bluespark.finance

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

class LoanQuoteServiceTest {
    private val engine = LoanQuoteService()
    private fun request(amount: Long = 1_000_000, months: Int = 3, rate: String = "24", method: LoanMethod = LoanMethod.FLAT) =
        QuoteRequest(amount, rate, months, PaymentFrequency.WEEKLY, method, 20_000, 50_000, 120_000, 30_000)

    @Test fun `weekly four weeks per month and rounding preserve repayments`() {
        val quote = engine.calculate(request())
        assertEquals(12, quote.instalments)
        assertEquals(1_000_000L, quote.principalPesewas)
        assertEquals(60_000L, quote.interestPesewas)
        assertEquals(1_060_000L, quote.repaymentPesewas)
        assertEquals(840_000L, quote.netCashPesewas)
        assertEquals(quote.repaymentPesewas, quote.schedulePesewas.sum())
    }
    @Test fun `zero interest creates zero-interest repayment`() {
        val q = engine.calculate(request(rate="0", method=LoanMethod.REDUCING))
        assertEquals(0L,q.interestPesewas)
        assertEquals(1_000_000L,q.repaymentPesewas)
    }
    @Test fun `reducing interest stays below flat interest on positive rate`() {
        val flat = engine.calculate(request())
        val reducing = engine.calculate(request(method=LoanMethod.REDUCING))
        assertTrue(reducing.interestPesewas < flat.interestPesewas)
    }
    @Test fun `negative principal rejected`() { assertFailsWith<IllegalArgumentException> { engine.calculate(request(amount=-1)) } }
    @Test fun `negative cash rejected`() { assertFailsWith<IllegalArgumentException> { engine.calculate(request(amount=100)) } }
    @Test fun `invalid term rejected`() { assertFailsWith<IllegalArgumentException> { engine.calculate(request(months=0)) } }
    @Test fun `invalid rate rejected`() { assertFailsWith<IllegalArgumentException> { engine.calculate(request(rate="150")) } }
    @Test fun `all weekly schedules balance`() {
        for (m in 1..60) {
            val q=engine.calculate(request(amount=1_234_567, months=m, rate="17.125", method=LoanMethod.REDUCING))
            assertEquals(q.repaymentPesewas, q.schedulePesewas.sum())
            assertEquals(m*4,q.schedulePesewas.size)
        }
    }
    @Test fun `term and annual rates are explicitly different`() {
        val annual=engine.calculate(request(rate="20"))
        val term=engine.calculate(request(rate="20").copy(rateBasis=RateBasis.FOR_THE_TERM))
        assertEquals(50_000L,annual.interestPesewas)
        assertEquals(200_000L,term.interestPesewas)
    }
    @Test fun `reducing term rate is rejected until policy confirmed`() {
        val r=QuoteRequest(100_000L,"20",12,PaymentFrequency.MONTHLY,LoanMethod.FLAT,0,0,0,0,RateBasis.FOR_THE_TERM)
        assertEquals(20_000L,engine.calculate(r).interestPesewas)
        assertFailsWith<IllegalArgumentException> { engine.calculate(r.copy(method=LoanMethod.REDUCING)) }
    }
    @Test fun `reducing contract has positive interest and balances`()  {
        val r=request(method=LoanMethod.REDUCING)
        val quote=engine.calculate(r)
        val schedule=RepaymentScheduleEngine(engine).generate(r,java.time.LocalDate.of(2026,1,1))
        assertTrue(quote.interestPesewas>0)
        assertEquals(quote.repaymentPesewas,schedule.instalments.sumOf{it.paymentPesewas})
        assertEquals(quote.interestPesewas,schedule.instalments.sumOf{it.interestPesewas})
    }
}
