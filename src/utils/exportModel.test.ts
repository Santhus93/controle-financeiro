import { describe, expect, it } from 'vitest'
import type { ExportData } from '../types/Export'
import type { Bill, BillPayment, Expense, Income } from '../types/Finance'
import type { InvoiceSummary, SavedInvoice } from '../types/Invoice'
import type { Receivable, ReceivablePayment } from '../types/Receivable'
import type { Settlement } from '../types/Settlement'
import type { SpaceMember } from '../types/Space'
import type { Transaction } from '../types/Transaction'
import { buildExportModel, monthsInPeriod, validateExportPeriod } from './exportModel'

const AUTHOR = {
  createdBy: {
    uid: 'user-1',
    name: 'Ana',
    email: 'ana@example.com',
  },
  createdAt: new Date('2024-01-02T12:00:00.000Z'),
}

const MEMBERS: SpaceMember[] = [
  { uid: 'u1', name: 'Ana', email: 'ana@example.com' },
  { uid: 'u2', name: 'Bia', email: 'bia@example.com' },
]

function makeInvoice(overrides: Partial<InvoiceSummary> = {}): InvoiceSummary {
  return {
    id: 'inv-1',
    referenceMonth: '2024-01',
    fileName: 'Nubank_2024-01-10.csv',
    card: 'Nubank',
    transactionCount: 0,
    totalExpenses: 0,
    totalRefunds: 0,
    totalPayments: 0,
    importedAt: new Date('2024-01-10T12:00:00.000Z'),
    ...AUTHOR,
    ...overrides,
  }
}

function makeTransaction(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 'tx-1',
    date: '2024-01-05',
    title: 'Mercado',
    originalTitle: 'MERCADO LTDA',
    amount: 100,
    type: 'purchase',
    category: 'Supermercado',
    ...overrides,
  }
}

function makeSavedInvoice(
  invoice: InvoiceSummary,
  transactions: Transaction[] = [],
): SavedInvoice {
  return { ...invoice, transactions }
}

function makeBill(overrides: Partial<Bill> = {}): Bill {
  return {
    id: 'bill-1',
    name: 'Energia',
    category: 'Energia',
    dueDay: 10,
    amount: 120,
    variable: true,
    startMonth: '2023-12',
    ...AUTHOR,
    ...overrides,
  }
}

function makeBillPayment(overrides: Partial<BillPayment> = {}): BillPayment {
  return {
    id: '2024-01_bill-1',
    billId: 'bill-1',
    month: '2024-01',
    amount: 110,
    ...AUTHOR,
    ...overrides,
  }
}

function makeIncome(overrides: Partial<Income> = {}): Income {
  return {
    id: 'income-1',
    name: 'Salário',
    amount: 5000,
    recurring: true,
    month: '2023-12',
    day: 5,
    ...AUTHOR,
    ...overrides,
  }
}

function makeExpense(overrides: Partial<Expense> = {}): Expense {
  return {
    id: 'exp-1',
    description: 'Mercado',
    amount: 100,
    date: '2024-01-15',
    category: 'Supermercado',
    method: 'Pix',
    ...AUTHOR,
    ...overrides,
  }
}

function makeSettlement(overrides: Partial<Settlement> = {}): Settlement {
  return {
    id: 'set-1',
    expenseId: 'exp-1',
    fromUid: 'u2',
    toUid: 'u1',
    amount: 40,
    ...AUTHOR,
    ...overrides,
  }
}

function makeReceivable(overrides: Partial<Receivable> = {}): Receivable {
  return {
    id: 'rec-1',
    description: 'Empréstimo',
    contact: { name: 'Carla', email: 'carla@example.com', phone: '11999999999' },
    amount: 200,
    dueDate: '2024-01-20',
    notes: 'Combinado',
    source: { type: 'manual' },
    ...AUTHOR,
    ...overrides,
  }
}

function makeReceivablePayment(
  overrides: Partial<ReceivablePayment> = {},
): ReceivablePayment {
  return {
    id: 'pay-1',
    receivableId: 'rec-1',
    amount: 100,
    paymentDate: '2024-01-25',
    notes: 'Parcial',
    ...AUTHOR,
    ...overrides,
  }
}

function makeData(overrides: Partial<ExportData> = {}): ExportData {
  return {
    invoices: [],
    savedInvoices: [],
    bills: [],
    billPayments: [],
    incomes: [],
    expenses: [],
    settlements: [],
    receivables: [],
    receivablePayments: [],
    members: [],
    ...overrides,
  }
}

describe('validateExportPeriod', () => {
  it('aceita período válido', () => {
    expect(validateExportPeriod('2024-01', '2024-03')).toEqual({ valid: true })
  })

  it('rejeita início posterior ao fim', () => {
    expect(validateExportPeriod('2024-04', '2024-03')).toEqual({
      valid: false,
      message: 'O mês inicial não pode ser posterior ao mês final.',
    })
  })

  it('rejeita período com mais de 36 meses', () => {
    const result = validateExportPeriod('2024-01', '2027-01')
    expect(result.valid).toBe(false)
    if (!result.valid) expect(result.message).toMatch(/36/)
  })

  it('rejeita mês inválido', () => {
    const result = validateExportPeriod('2024-13', '2024-12')
    expect(result.valid).toBe(false)
  })
})

describe('monthsInPeriod', () => {
  it('inclui início e fim', () => {
    expect(monthsInPeriod('2024-01', '2024-03')).toEqual([
      '2024-01',
      '2024-02',
      '2024-03',
    ])
  })
})

describe('buildExportModel', () => {
  it('gera resumo zerado para mês sem dados', () => {
    const model = buildExportModel(
      makeData({ invoices: [makeInvoice({ totalExpenses: 100 })] }),
      '2024-01',
      '2024-02',
    )

    expect(model.resumo.rows).toHaveLength(2)
    expect(model.resumo.rows[1]).toMatchObject({
      competencia: '2024-02',
      receitas: 0,
      cartao: 0,
      contas_fixas: 0,
      gastos_avulsos: 0,
      saidas: 0,
      sobra: 0,
      comprometimento_pct: null,
      qtd_faturas: 0,
      qtd_contas: 0,
      qtd_gastos: 0,
    })
  })

  it('filtra faturas por referenceMonth', () => {
    const model = buildExportModel(
      makeData({
        invoices: [
          makeInvoice({ referenceMonth: '2024-01' }),
          makeInvoice({ id: 'inv-2', referenceMonth: '2024-03' }),
        ],
      }),
      '2024-01',
      '2024-02',
    )

    expect(model.faturas.rows.map((row) => row.referencia_fatura)).toEqual(['2024-01'])
  })

  it('filtra transações pela competência da fatura, não pela data individual', () => {
    const invoice = makeInvoice({ referenceMonth: '2024-01' })
    const model = buildExportModel(
      makeData({
        invoices: [invoice],
        savedInvoices: [
          makeSavedInvoice(invoice, [makeTransaction({ date: '2023-12-30' })]),
        ],
      }),
      '2024-01',
      '2024-01',
    )

    expect(model.transacoes.rows).toHaveLength(1)
    expect(model.transacoes.rows[0].data).toBe('2023-12-30')
  })

  it('mantém múltiplas faturas no mesmo mês e soma o cartão', () => {
    const model = buildExportModel(
      makeData({
        invoices: [
          makeInvoice({ id: 'inv-1', totalExpenses: 100 }),
          makeInvoice({ id: 'inv-2', card: 'Outro', totalExpenses: 50 }),
        ],
      }),
      '2024-01',
      '2024-01',
    )

    expect(model.faturas.rows).toHaveLength(2)
    expect(model.resumo.rows[0].cartao).toBe(150)
  })

  it('inclui receita recorrente iniciada antes do período', () => {
    const model = buildExportModel(
      makeData({ incomes: [makeIncome({ recurring: true, month: '2023-12' })] }),
      '2024-01',
      '2024-03',
    )

    expect(model.receitas.rows).toHaveLength(1)
    expect(model.receitas.rows[0].recorrente).toBe(true)
  })

  it('inclui receita única somente dentro do período', () => {
    const model = buildExportModel(
      makeData({
        incomes: [
          makeIncome({ id: 'in-1', recurring: false, month: '2023-12' }),
          makeIncome({ id: 'in-2', recurring: false, month: '2024-02' }),
        ],
      }),
      '2024-01',
      '2024-03',
    )

    expect(model.receitas.rows).toHaveLength(1)
    expect(model.receitas.rows[0].mes_inicio).toBe('2024-02')
  })

  it('não expande contas fixas por mês', () => {
    const model = buildExportModel(
      makeData({ bills: [makeBill({ startMonth: '2023-12' })] }),
      '2024-01',
      '2024-03',
    )

    expect(model.contasFixas.rows).toHaveLength(1)
    expect(model.contasFixas.rows[0].mes_inicio).toBe('2023-12')
  })

  it('filtra pagamentos de contas por competência', () => {
    const model = buildExportModel(
      makeData({
        bills: [makeBill()],
        billPayments: [
          makeBillPayment({ id: '2024-01_bill-1', month: '2024-01' }),
          makeBillPayment({ id: '2024-02_bill-1', month: '2024-02' }),
        ],
      }),
      '2024-01',
      '2024-01',
    )

    expect(model.pagamentosContas.rows).toHaveLength(1)
    expect(model.pagamentosContas.rows[0].competencia).toBe('2024-01')
    expect(model.pagamentosContas.rows[0].conta_nome).toBe('Energia')
  })

  it('filtra gastos avulsos por data', () => {
    const model = buildExportModel(
      makeData({
        expenses: [
          makeExpense({ id: 'exp-1', date: '2024-01-15' }),
          makeExpense({ id: 'exp-2', date: '2024-02-15' }),
        ],
      }),
      '2024-01',
      '2024-01',
    )

    expect(model.gastosAvulsos.rows).toHaveLength(1)
    expect(model.gastosAvulsos.rows[0].data).toBe('2024-01-15')
  })

  it('exporta divisões sem somar shares ao valor do gasto', () => {
    const model = buildExportModel(
      makeData({
        expenses: [
          makeExpense({
            amount: 100,
            split: {
              paidByUid: 'u1',
              shares: [
                { uid: 'u1', name: 'Ana', amount: 60 },
                { uid: 'u2', name: 'Bia', email: 'bia@example.com', amount: 40 },
              ],
            },
          }),
        ],
        members: MEMBERS,
      }),
      '2024-01',
      '2024-01',
    )

    expect(model.gastosAvulsos.rows[0].valor).toBe(100)
    expect(model.divisoes.rows).toHaveLength(2)
    expect(model.divisoes.rows.reduce((sum, row) => sum + row.valor_parte, 0)).toBe(100)
  })

  it('vincula acerto ao gasto e usa referência local', () => {
    const model = buildExportModel(
      makeData({
        expenses: [makeExpense({ id: 'exp-1' })],
        settlements: [makeSettlement({ expenseId: 'exp-1' })],
        members: MEMBERS,
      }),
      '2024-01',
      '2024-01',
    )

    expect(model.acertos.rows).toHaveLength(1)
    expect(model.acertos.rows[0].gasto_ref).toBe('GA-001')
    expect(model.acertos.rows[0].de_nome).toBe('Bia')
    expect(model.acertos.rows[0].para_nome).toBe('Ana')
    expect(model.warnings).toEqual([])
  })

  it('omite acerto órfão e registra aviso', () => {
    const model = buildExportModel(
      makeData({
        settlements: [makeSettlement({ expenseId: 'exp-inexistente' })],
      }),
      '2024-01',
      '2024-01',
    )

    expect(model.acertos.rows).toHaveLength(0)
    expect(model.warnings[0]).toMatch(/órfão/i)
  })

  it('filtra cobrança por vencimento', () => {
    const model = buildExportModel(
      makeData({ receivables: [makeReceivable({ dueDate: '2024-01-20' })] }),
      '2024-01',
      '2024-01',
    )

    expect(model.aReceber.rows).toHaveLength(1)
    expect(model.aReceber.rows[0].origem_data).toBe('vencimento')
    expect(model.aReceber.rows[0].vencimento).toBe('2024-01-20')
  })

  it('usa createdAt quando a cobrança não tem vencimento', () => {
    const receivable = makeReceivable()
    delete receivable.dueDate
    receivable.createdAt = new Date('2024-01-02T12:00:00.000Z')

    const model = buildExportModel(
      makeData({ receivables: [receivable] }),
      '2024-01',
      '2024-01',
    )

    expect(model.aReceber.rows).toHaveLength(1)
    expect(model.aReceber.rows[0].origem_data).toBe('criacao')
    expect(model.aReceber.rows[0].data_criacao).toBe('2024-01-02')
    expect(model.aReceber.rows[0].vencimento).toBe('')
  })

  it('inclui cobrança sem data no grupo não informada', () => {
    const receivable = makeReceivable()
    delete receivable.dueDate
    delete receivable.createdAt

    const model = buildExportModel(
      makeData({ receivables: [receivable] }),
      '2030-01',
      '2030-01',
    )

    expect(model.aReceber.rows).toHaveLength(1)
    expect(model.aReceber.rows[0].origem_data).toBe('nao_informada')
  })

  it('filtra recebimentos por paymentDate e vincula à cobrança', () => {
    const model = buildExportModel(
      makeData({
        receivables: [makeReceivable({ dueDate: '2024-01-20' })],
        receivablePayments: [
          makeReceivablePayment({ id: 'pay-1', paymentDate: '2024-01-25' }),
          makeReceivablePayment({ id: 'pay-2', paymentDate: '2024-02-25' }),
        ],
      }),
      '2024-01',
      '2024-01',
    )

    expect(model.recebimentos.rows).toHaveLength(1)
    expect(model.recebimentos.rows[0].cobranca_ref).toBe('CR-001')
    expect(model.recebimentos.rows[0].data_recebimento).toBe('2024-01-25')
  })

  it('gera campos de autoria vazios quando não há autoria', () => {
    const expense = makeExpense()
    delete expense.createdBy
    delete expense.createdAt

    const withoutAuthor = buildExportModel(
      makeData({ expenses: [expense] }),
      '2024-01',
      '2024-01',
    )

    expect(withoutAuthor.gastosAvulsos.rows[0].autor_nome).toBe('')
    expect(withoutAuthor.gastosAvulsos.rows[0].autor_email).toBe('')

    const withAuthor = buildExportModel(
      makeData({ bills: [makeBill()] }),
      '2024-01',
      '2024-01',
    )

    expect(withAuthor.contasFixas.rows[0].autor_nome).toBe('Ana')
    expect(withAuthor.contasFixas.rows[0].autor_email).toBe('ana@example.com')
  })

  it('não exporta UID nem IDs internos', () => {
    const model = buildExportModel(
      makeData({
        invoices: [makeInvoice({ id: 'inv-1' })],
        expenses: [
          makeExpense({
            id: 'exp-1',
            split: {
              paidByUid: 'u1',
              shares: [
                { uid: 'u1', name: 'Ana', amount: 60 },
                { uid: 'u2', name: 'Bia', amount: 40 },
              ],
            },
          }),
        ],
        settlements: [makeSettlement({ id: 'set-1', expenseId: 'exp-1' })],
        receivables: [makeReceivable({ id: 'rec-1' })],
        receivablePayments: [makeReceivablePayment({ id: 'pay-1', receivableId: 'rec-1' })],
        members: MEMBERS,
      }),
      '2024-01',
      '2024-01',
    )

    const serialized = JSON.stringify(model)
    expect(serialized).not.toContain('user-1')
    expect(serialized).not.toContain('u1')
    expect(serialized).not.toContain('u2')
    expect(serialized).not.toContain('inv-1')
    expect(serialized).not.toContain('exp-1')
    expect(serialized).not.toContain('set-1')
    expect(serialized).not.toContain('rec-1')
    expect(serialized).not.toContain('pay-1')
  })

  it('mantém valores monetários como number', () => {
    const model = buildExportModel(
      makeData({
        invoices: [makeInvoice({ totalExpenses: 100 })],
        expenses: [makeExpense({ amount: 50 })],
        receivables: [makeReceivable({ amount: 200 })],
      }),
      '2024-01',
      '2024-01',
    )

    expect(typeof model.resumo.rows[0].cartao).toBe('number')
    expect(typeof model.faturas.rows[0].total_compras).toBe('number')
    expect(typeof model.gastosAvulsos.rows[0].valor).toBe('number')
    expect(typeof model.aReceber.rows[0].valor).toBe('number')
  })

  it('usa somente os dados do escopo recebido', () => {
    const personal = buildExportModel(
      makeData({ invoices: [makeInvoice({ id: 'personal-inv', card: 'Nubank' })] }),
      '2024-01',
      '2024-01',
    )
    const shared = buildExportModel(
      makeData({ invoices: [makeInvoice({ id: 'space-inv', card: 'Empresa' })] }),
      '2024-01',
      '2024-01',
    )

    expect(personal.faturas.rows.map((row) => row.cartao)).toEqual(['Nubank'])
    expect(shared.faturas.rows.map((row) => row.cartao)).toEqual(['Empresa'])
  })
})
