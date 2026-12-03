import type { Bill, Expense } from '../types/Finance'
import type { InvoiceSummary, SavedInvoice } from '../types/Invoice'
import type { Receivable } from '../types/Receivable'
import type { SpaceMember } from '../types/Space'
import type {
  AReceberExportRow,
  AcertoExportRow,
  ContaFixaExportRow,
  DivisaoExportRow,
  ExportData,
  ExportModel,
  ExportOptions,
  FaturaExportRow,
  GastoAvulsoExportRow,
  MetadadosExportRow,
  PagamentoContaExportRow,
  RecebimentoExportRow,
  ReceitaExportRow,
  ResumoExportRow,
  TransacaoExportRow,
} from '../types/Export'
import { EXPORT_COLUMNS } from '../types/Export'
import { computeMonthSummary, invoiceNet, type FinanceData } from './monthPlan'

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const MAX_PERIOD_MONTHS = 36

export type ExportPeriodValidation =
  | { valid: true }
  | { valid: false; message: string }

function monthIndex(month: string): number {
  const [year, monthNumber] = month.split('-').map(Number)
  return year * 12 + (monthNumber - 1)
}

function monthFromIndex(index: number): string {
  const year = Math.floor(index / 12)
  const month = (index % 12) + 1
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`
}

function shiftMonth(month: string, amount: number): string {
  return monthFromIndex(monthIndex(month) + amount)
}

export function validateExportPeriod(
  startMonth: string,
  endMonth: string,
): ExportPeriodValidation {
  if (!MONTH_PATTERN.test(startMonth)) {
    return { valid: false, message: 'Mês inicial inválido. Use o formato AAAA-MM.' }
  }

  if (!MONTH_PATTERN.test(endMonth)) {
    return { valid: false, message: 'Mês final inválido. Use o formato AAAA-MM.' }
  }

  const start = monthIndex(startMonth)
  const end = monthIndex(endMonth)

  if (start > end) {
    return { valid: false, message: 'O mês inicial não pode ser posterior ao mês final.' }
  }

  if (end - start + 1 > MAX_PERIOD_MONTHS) {
    return { valid: false, message: `O período máximo é de ${MAX_PERIOD_MONTHS} meses.` }
  }

  return { valid: true }
}

export function monthsInPeriod(startMonth: string, endMonth: string): string[] {
  const validation = validateExportPeriod(startMonth, endMonth)
  if (!validation.valid) throw new RangeError(validation.message)

  const start = monthIndex(startMonth)
  const end = monthIndex(endMonth)
  const months: string[] = []

  for (let index = start; index <= end; index += 1) {
    months.push(monthFromIndex(index))
  }

  return months
}

function monthInPeriod(month: string, startMonth: string, endMonth: string): boolean {
  return MONTH_PATTERN.test(month) && month >= startMonth && month <= endMonth
}

function dateInPeriod(
  value: string | null | undefined,
  startMonth: string,
  endMonth: string,
): boolean {
  if (!value || !DATE_PATTERN.test(value)) return false
  const endExclusive = `${shiftMonth(endMonth, 1)}-01`
  return value >= `${startMonth}-01` && value < endExclusive
}

function dateOnly(value: Date | null | undefined): string {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) return ''
  return value.toISOString().slice(0, 10)
}

interface AuthoredLike {
  createdBy?: { name?: string; email?: string } | null
}

function authorColumns(entity: AuthoredLike): { autor_nome: string; autor_email: string } {
  return {
    autor_nome: entity.createdBy?.name?.trim() || '',
    autor_email: entity.createdBy?.email?.trim() || '',
  }
}

function sortInvoices(items: InvoiceSummary[]): InvoiceSummary[] {
  return [...items].sort((a, b) => {
    if (a.referenceMonth !== b.referenceMonth) {
      return a.referenceMonth.localeCompare(b.referenceMonth)
    }
    if (a.card !== b.card) return a.card.localeCompare(b.card, 'pt-BR')
    return a.fileName !== b.fileName
      ? a.fileName.localeCompare(b.fileName, 'pt-BR')
      : a.id.localeCompare(b.id)
  })
}

function sortSavedInvoices(items: SavedInvoice[]): SavedInvoice[] {
  return [...items].sort((a, b) => {
    if (a.referenceMonth !== b.referenceMonth) {
      return a.referenceMonth.localeCompare(b.referenceMonth)
    }
    if (a.card !== b.card) return a.card.localeCompare(b.card, 'pt-BR')
    return a.fileName !== b.fileName
      ? a.fileName.localeCompare(b.fileName, 'pt-BR')
      : a.id.localeCompare(b.id)
  })
}

function compareExpenses(a: Expense, b: Expense): number {
  if (a.date !== b.date) return a.date.localeCompare(b.date)
  const byDescription = a.description.localeCompare(b.description, 'pt-BR')
  return byDescription !== 0 ? byDescription : a.id.localeCompare(b.id)
}

function compareBills(a: Bill, b: Bill): number {
  if (a.startMonth !== b.startMonth) return a.startMonth.localeCompare(b.startMonth)
  const byName = a.name.localeCompare(b.name, 'pt-BR')
  return byName !== 0 ? byName : a.id.localeCompare(b.id)
}

function memberIndex(members: SpaceMember[]): Map<string, SpaceMember> {
  return new Map(members.map((member) => [member.uid, member]))
}

function memberName(
  uid: string,
  members: Map<string, SpaceMember>,
  share?: { name?: string; email?: string },
): string {
  const name = share?.name?.trim() || members.get(uid)?.name?.trim() || ''
  const email = share?.email?.trim() || members.get(uid)?.email?.trim() || ''
  return name || email
}

function memberEmail(
  uid: string,
  members: Map<string, SpaceMember>,
  share?: { email?: string },
): string {
  return share?.email?.trim() || members.get(uid)?.email?.trim() || ''
}

function localRef(prefix: string, index: number): string {
  return `${prefix}-${String(index + 1).padStart(3, '0')}`
}

interface ReceivableReference {
  date: string
  origin: 'vencimento' | 'criacao' | 'nao_informada'
}

function receivableReference(receivable: Receivable): ReceivableReference {
  if (receivable.dueDate) {
    return { date: receivable.dueDate, origin: 'vencimento' }
  }

  const created = dateOnly(receivable.createdAt)
  if (created) return { date: created, origin: 'criacao' }

  return { date: '', origin: 'nao_informada' }
}

export function buildExportModel(
  data: ExportData,
  startMonth: string,
  endMonth: string,
  options: ExportOptions = {},
): ExportModel {
  const validation = validateExportPeriod(startMonth, endMonth)
  if (!validation.valid) throw new RangeError(validation.message)

  const months = monthsInPeriod(startMonth, endMonth)
  const warnings: string[] = []

  const financeData: FinanceData = {
    invoices: data.invoices,
    bills: data.bills,
    payments: data.billPayments,
    incomes: data.incomes,
    expenses: data.expenses,
  }

  const resumoRows: ResumoExportRow[] = months.map((month) => {
    const summary = computeMonthSummary(month, financeData)
    return {
      competencia: month,
      receitas: summary.income,
      cartao: summary.card,
      contas_fixas: summary.bills,
      gastos_avulsos: summary.expenses,
      saidas: summary.outflow,
      sobra: summary.leftover,
      comprometimento_pct: summary.committed,
      qtd_faturas: summary.cardCount,
      qtd_contas: summary.billsCount,
      qtd_gastos: summary.expensesCount,
    }
  })

  const invoicesInPeriod = sortInvoices(
    data.invoices.filter((invoice) =>
      monthInPeriod(invoice.referenceMonth, startMonth, endMonth),
    ),
  )

  const faturasRows: FaturaExportRow[] = invoicesInPeriod.map((invoice) => ({
    referencia_fatura: invoice.referenceMonth,
    cartao: invoice.card,
    arquivo: invoice.fileName,
    qtd_transacoes: invoice.transactionCount,
    total_compras: invoice.totalExpenses,
    total_estornos: invoice.totalRefunds,
    total_pagamentos: invoice.totalPayments,
    valor_liquido: invoiceNet(invoice),
    importado_em: dateOnly(invoice.importedAt),
    ...authorColumns(invoice),
  }))

  const savedInvoicesInPeriod = sortSavedInvoices(
    data.savedInvoices.filter((invoice) =>
      monthInPeriod(invoice.referenceMonth, startMonth, endMonth),
    ),
  )

  const transacoesRows: TransacaoExportRow[] = savedInvoicesInPeriod.flatMap((invoice) =>
    [...invoice.transactions]
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date)
        const byTitle = a.title.localeCompare(b.title, 'pt-BR')
        return byTitle !== 0 ? byTitle : a.id.localeCompare(b.id)
      })
      .map((transaction) => ({
        referencia_fatura: invoice.referenceMonth,
        cartao: invoice.card,
        data: transaction.date,
        estabelecimento: transaction.title,
        titulo_original: transaction.originalTitle,
        valor: transaction.amount,
        tipo: transaction.type,
        categoria: transaction.category,
        parcela_atual: transaction.installment?.current ?? null,
        parcela_total: transaction.installment?.total ?? null,
      })),
  )

  const contasFixasRows: ContaFixaExportRow[] = [...data.bills]
    .filter((bill) => MONTH_PATTERN.test(bill.startMonth) && bill.startMonth <= endMonth)
    .sort(compareBills)
    .map((bill) => ({
      nome: bill.name,
      categoria: bill.category,
      dia_vencimento: bill.dueDay,
      valor: bill.amount,
      variavel: bill.variable,
      mes_inicio: bill.startMonth,
      ...authorColumns(bill),
    }))

  const billById = new Map(data.bills.map((bill) => [bill.id, bill]))

  const pagamentosContasRows: PagamentoContaExportRow[] = [...data.billPayments]
    .filter((payment) => monthInPeriod(payment.month, startMonth, endMonth))
    .sort((a, b) => {
      if (a.month !== b.month) return a.month.localeCompare(b.month)
      const aName = billById.get(a.billId)?.name ?? ''
      const bName = billById.get(b.billId)?.name ?? ''
      const byName = aName.localeCompare(bName, 'pt-BR')
      return byName !== 0 ? byName : a.id.localeCompare(b.id)
    })
    .map((payment) => ({
      competencia: payment.month,
      conta_nome: billById.get(payment.billId)?.name ?? '',
      valor_pago: payment.amount,
      ...authorColumns(payment),
    }))

  const receitasRows: ReceitaExportRow[] = [...data.incomes]
    .filter((income) =>
      income.recurring
        ? MONTH_PATTERN.test(income.month) && income.month <= endMonth
        : monthInPeriod(income.month, startMonth, endMonth),
    )
    .sort((a, b) => {
      if (a.month !== b.month) return a.month.localeCompare(b.month)
      const byName = a.name.localeCompare(b.name, 'pt-BR')
      return byName !== 0 ? byName : a.id.localeCompare(b.id)
    })
    .map((income) => ({
      nome: income.name,
      valor: income.amount,
      recorrente: income.recurring,
      mes_inicio: income.month,
      dia: income.day,
      ...authorColumns(income),
    }))

  const expensesInPeriod = [...data.expenses]
    .filter((expense) => dateInPeriod(expense.date, startMonth, endMonth))
    .sort(compareExpenses)

  const members = memberIndex(data.members)
  const expenseRefs = new Map<string, string>()
  const gastosAvulsosRows: GastoAvulsoExportRow[] = expensesInPeriod.map(
    (expense, index) => {
      const ref = localRef('GA', index)
      expenseRefs.set(expense.id, ref)

      const payerUid = expense.split?.paidByUid
      const payerShare = expense.split?.shares.find((share) => share.uid === payerUid)

      return {
        gasto_ref: ref,
        data: expense.date,
        descricao: expense.description,
        valor: expense.amount,
        categoria: expense.category,
        metodo: expense.method,
        tem_divisao: Boolean(expense.split),
        pagador_nome: payerUid ? memberName(payerUid, members, payerShare) : '',
        ...authorColumns(expense),
      }
    },
  )

  const divisoesRows: DivisaoExportRow[] = expensesInPeriod.flatMap((expense) => {
    if (!expense.split) return []
    const ref = expenseRefs.get(expense.id)
    if (!ref) return []

    const payerUid = expense.split.paidByUid
    const payerShare = expense.split.shares.find((share) => share.uid === payerUid)
    const payerName = memberName(payerUid, members, payerShare)

    return expense.split.shares.map((share) => ({
      gasto_ref: ref,
      data_gasto: expense.date,
      descricao_gasto: expense.description,
      pagador_nome: payerName,
      participante_nome: memberName(share.uid, members, share),
      participante_email: memberEmail(share.uid, members, share),
      valor_parte: share.amount,
    }))
  })

  const expenseById = new Map(data.expenses.map((expense) => [expense.id, expense]))
  const acertosRows: AcertoExportRow[] = []
  let orphanSettlements = 0

  data.settlements.forEach((settlement) => {
    const expense = expenseById.get(settlement.expenseId)
    if (!expense) {
      orphanSettlements += 1
      return
    }

    if (!dateInPeriod(expense.date, startMonth, endMonth)) return

    const ref = expenseRefs.get(expense.id)
    if (!ref) return

    acertosRows.push({
      gasto_ref: ref,
      data_gasto: expense.date,
      descricao_gasto: expense.description,
      de_nome: memberName(settlement.fromUid, members),
      para_nome: memberName(settlement.toUid, members),
      valor: settlement.amount,
      registrado_em: dateOnly(settlement.createdAt),
      ...authorColumns(settlement),
    })
  })

  acertosRows.sort((a, b) => {
    if (a.data_gasto !== b.data_gasto) return a.data_gasto.localeCompare(b.data_gasto)
    const byDescription = a.descricao_gasto.localeCompare(b.descricao_gasto, 'pt-BR')
    if (byDescription !== 0) return byDescription
    return a.registrado_em.localeCompare(b.registrado_em)
  })

  if (orphanSettlements > 0) {
    warnings.push(`Acertos órfãos ignorados: ${orphanSettlements}.`)
  }

  const invoiceById = new Map(data.invoices.map((invoice) => [invoice.id, invoice]))
  const savedInvoiceById = new Map(
    data.savedInvoices.map((invoice) => [invoice.id, invoice]),
  )

  const receivablesInPeriod = [...data.receivables]
    .filter((receivable) => {
      const reference = receivableReference(receivable)
      if (reference.origin === 'nao_informada') return true
      return dateInPeriod(reference.date, startMonth, endMonth)
    })
    .sort((a, b) => {
      const aReference = receivableReference(a)
      const bReference = receivableReference(b)

      if (aReference.date !== bReference.date) {
        if (!aReference.date) return 1
        if (!bReference.date) return -1
        return aReference.date.localeCompare(bReference.date)
      }

      const byDescription = a.description.localeCompare(b.description, 'pt-BR')
      return byDescription !== 0 ? byDescription : a.id.localeCompare(b.id)
    })

  const receivableRefs = new Map<string, string>()

  const aReceberRows: AReceberExportRow[] = receivablesInPeriod.map(
    (receivable, index) => {
      const ref = localRef('CR', index)
      receivableRefs.set(receivable.id, ref)

      const reference = receivableReference(receivable)
      let faturaReferencia = ''
      let transacaoTitulo = ''

      if (receivable.source.type === 'card_transaction') {
        const invoiceId = receivable.source.invoiceId ?? ''
        const transactionId = receivable.source.transactionId ?? ''
        faturaReferencia = invoiceById.get(invoiceId)?.referenceMonth ?? ''
        transacaoTitulo =
          savedInvoiceById
            .get(invoiceId)
            ?.transactions.find((transaction) => transaction.id === transactionId)?.title ?? ''
      }

      return {
        cobranca_ref: ref,
        descricao: receivable.description,
        contato_nome: receivable.contact.name,
        contato_email: receivable.contact.email ?? '',
        contato_telefone: receivable.contact.phone ?? '',
        valor: receivable.amount,
        vencimento: receivable.dueDate ?? '',
        data_criacao: dateOnly(receivable.createdAt),
        origem_data: reference.origin,
        observacoes: receivable.notes ?? '',
        origem: receivable.source.type === 'card_transaction' ? 'cartao' : 'manual',
        fatura_referencia: faturaReferencia,
        transacao_titulo: transacaoTitulo,
        ...authorColumns(receivable),
      }
    },
  )

  const receivableById = new Map(
    data.receivables.map((receivable) => [receivable.id, receivable]),
  )
  let orphanPayments = 0

  const recebimentosRows: RecebimentoExportRow[] = data.receivablePayments
    .filter((payment) => dateInPeriod(payment.paymentDate, startMonth, endMonth))
    .map((payment) => {
      const receivable = receivableById.get(payment.receivableId)
      if (!receivable) orphanPayments += 1

      return {
        cobranca_ref: receivableRefs.get(payment.receivableId) ?? '',
        descricao_cobranca: receivable?.description ?? '',
        contato_nome: receivable?.contact.name ?? '',
        data_recebimento: payment.paymentDate,
        valor: payment.amount,
        observacoes: payment.notes ?? '',
        ...authorColumns(payment),
      }
    })
    .sort((a, b) => {
      if (a.data_recebimento !== b.data_recebimento) {
        return a.data_recebimento.localeCompare(b.data_recebimento)
      }
      return a.descricao_cobranca.localeCompare(b.descricao_cobranca, 'pt-BR')
    })

  if (orphanPayments > 0) {
    warnings.push(`Recebimentos sem cobrança vinculada: ${orphanPayments}.`)
  }

  const metadadosRows: MetadadosExportRow[] = [
    {
      escopo_tipo: options.scopeType ?? '',
      escopo_nome: options.scopeName ?? '',
      periodo_inicio: startMonth,
      periodo_fim: endMonth,
      gerado_em: options.generatedAt ?? '',
      moeda: 'BRL',
    },
  ]

  return {
    resumo: { columns: EXPORT_COLUMNS.resumo, rows: resumoRows },
    faturas: { columns: EXPORT_COLUMNS.faturas, rows: faturasRows },
    transacoes: { columns: EXPORT_COLUMNS.transacoes, rows: transacoesRows },
    contasFixas: { columns: EXPORT_COLUMNS.contasFixas, rows: contasFixasRows },
    pagamentosContas: {
      columns: EXPORT_COLUMNS.pagamentosContas,
      rows: pagamentosContasRows,
    },
    receitas: { columns: EXPORT_COLUMNS.receitas, rows: receitasRows },
    gastosAvulsos: { columns: EXPORT_COLUMNS.gastosAvulsos, rows: gastosAvulsosRows },
    divisoes: { columns: EXPORT_COLUMNS.divisoes, rows: divisoesRows },
    acertos: { columns: EXPORT_COLUMNS.acertos, rows: acertosRows },
    aReceber: { columns: EXPORT_COLUMNS.aReceber, rows: aReceberRows },
    recebimentos: { columns: EXPORT_COLUMNS.recebimentos, rows: recebimentosRows },
    metadados: { columns: EXPORT_COLUMNS.metadados, rows: metadadosRows },
    warnings,
  }
}
