package com.bluespark.domain

import java.math.BigDecimal
import java.time.LocalDate
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class FinancialControlsTest {
    private val penalty=PenaltyEngine()
    private val day=LocalDate.parse("2026-12-27")
    @Test fun `penalty only charges overdue instalment amounts`() {
        val policy=PenaltyPolicy("PEN-2026-01",BigDecimal("12.0"),2)
        val result=penalty.assess(policy,listOf(
            OverdueComponent(100_000,day.minusDays(12)),
            OverdueComponent(0,day.minusDays(40)),
            OverdueComponent(20_000,day.plusDays(1))
        ),day)
        assertEquals(329L,result.totalPesewas)
        assertEquals(listOf(329L,0L,0L),result.componentChargesPesewas)
    }
    @Test fun `grace and future obligations have no late fee`() {
        val policy=PenaltyPolicy("PEN-2026-01",BigDecimal("25"),5)
        assertEquals(0L,penalty.assess(policy,listOf(OverdueComponent(100_000,day.minusDays(4))),day).totalPesewas)
        assertEquals(0L,penalty.assess(policy,listOf(OverdueComponent(100_000,day.plusDays(2))),day).totalPesewas)
    }
    @Test fun `penalty rates and unlawful minimum fees rejected`() {
        assertFailsWith<IllegalArgumentException>{PenaltyPolicy("PEN-2026-01",BigDecimal("150"),0)}
        assertFailsWith<IllegalArgumentException>{PenaltyPolicy("PEN-2026-01",BigDecimal("15"),0,100)}
    }
    @Test fun `journal balances and enforces branch`() {
        val branch=UUID.randomUUID()
        val cash=LedgerAccount(UUID.randomUUID(),branch,"CASH",LedgerClass.ASSET)
        val loan=LedgerAccount(UUID.randomUUID(),branch,"LOANS",LedgerClass.ASSET)
        val journal=JournalValidator().create(branch,UUID.randomUUID(),"TX-DEMO-1111",day,
            listOf(JournalLine(cash,debitPesewas=120_000),JournalLine(loan,creditPesewas=120_000)))
        assertEquals(120_000L,journal.totalDebitPesewas)
        assertEquals(120_000L,journal.totalCreditPesewas)
        assertFailsWith<IllegalArgumentException>{
            JournalValidator().create(branch,UUID.randomUUID(),"TX-DEMO-2222",day,
                listOf(JournalLine(cash,debitPesewas=120_000),JournalLine(loan,creditPesewas=100_000)))
        }
        val wrongBranch=LedgerAccount(UUID.randomUUID(),UUID.randomUUID(),"OTHER",LedgerClass.ASSET)
        assertFailsWith<IllegalArgumentException>{
            JournalValidator().create(branch,UUID.randomUUID(),"TX-DEMO-3333",day,
                listOf(JournalLine(cash,debitPesewas=120_000),JournalLine(wrongBranch,creditPesewas=120_000)))
        }
    }
}
