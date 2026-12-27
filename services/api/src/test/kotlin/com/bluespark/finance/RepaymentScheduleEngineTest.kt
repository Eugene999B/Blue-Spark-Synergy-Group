package com.bluespark.finance

import java.time.LocalDate
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

class RepaymentScheduleEngineTest {
    private val engine=RepaymentScheduleEngine()
    private val date=LocalDate.parse("2026-12-27")
    private fun terms(rate:String="24",months:Int=3,method:LoanMethod=LoanMethod.FLAT,
                      frequency:PaymentFrequency=PaymentFrequency.WEEKLY,amount:Long=1_000_000L)=
        QuoteRequest(amount,rate,months,frequency,method)
    @Test fun `week-one begins seven days after actual disbursement`() {
        val r=engine.generate(terms(),date)
        assertEquals(12,r.instalments.size)
        assertEquals(date.plusWeeks(1),r.firstDueDate)
        assertEquals(date.plusWeeks(12),r.lastDueDate)
        assertEquals("FOUR_WEEKLY_INSTALMENTS",r.contractualMonthDefinition)
        assertEquals(1_060_000L,r.totalRepaymentPesewas)
        assertEquals(0L,r.instalments.last().principalBalancePesewas)
    }
    @Test fun `calendar monthly dates stay anchored to original disbursement date`() {
        val date=LocalDate.parse("2027-01-31")
        val r=engine.generate(terms(frequency=PaymentFrequency.MONTHLY),date)
        assertEquals(3,r.instalments.size)
        assertEquals(LocalDate.parse("2027-02-28"),r.firstDueDate)
        assertEquals(LocalDate.parse("2027-03-31"),r.instalments[1].dueDate)
        assertEquals(LocalDate.parse("2027-04-30"),r.lastDueDate)
    }
    @Test fun `flat and reducing schedules reconcile every pesewa`() {
        for(m in listOf(1,2,3,6,12,24,36,60))
          for(rate in listOf("0","12","17.125","24","48","100"))
            for(method in LoanMethod.entries)
              for(frequency in PaymentFrequency.entries) {
                val input=terms(rate,m,method,frequency,1_234_567L)
                val result=engine.generate(input,date)
                assertEquals(input.principalPesewas,result.instalments.sumOf{it.principalPesewas})
                assertEquals(result.interestPesewas,result.instalments.sumOf{it.interestPesewas})
                assertEquals(result.totalRepaymentPesewas,result.instalments.sumOf{it.paymentPesewas})
                assertEquals(0L,result.instalments.last().principalBalancePesewas)
                assertTrue(result.instalments.all{it.paymentPesewas>0 && it.principalBalancePesewas>=0})
              }
    }
    @Test fun `bad dates rejected before contract generation`() {
        assertFailsWith<IllegalArgumentException>{engine.generate(terms(),LocalDate.parse("1800-01-01"))}
    }
}
