import type { Bill, BillPayment, Expense, Income } from './Finance'
import type { InvoiceSummary, SavedInvoice } from './Invoice'
import type { Receivable, ReceivablePayment } from './Receivable'
import type { Settlement } from './Settlement'
import type { SpaceMember } from './Space'

/** Dados já isolados pelo escopo ativo (Pessoal ou um espaço compartilhado). */
export interface ExportData {
  invoices: InvoiceSummary[]
  savedInvoices: SavedInvoice[]
  bills: Bill[]
  billPayments: BillPayment[]
  incomes: Income[]
  expenses: Expense[]
  settlements: Settlement[]
  receivables: Receivable[]
  receivablePayments: ReceivablePayment[]
  members: SpaceMember[]
}

export type ExportFormat = 'xlsx' | 'zip-csv'

export interface ExportOptions {
  /** ISO 8601. O modelo não lê o relógio para continuar determinístico. */
  generatedAt?: string
  scopeType?: 'personal' | 'space'
  scopeName?: string
}

export interface ExportTable<Row> {
  columns: readonly string[]
  rows: Row[]
}

export interface ResumoExportRow {
  competencia: string
  receitas: number
  cartao: number
  contas_fixas: number
  gastos_avulsos: number
  saidas: number
  sobra: number
  comprometimento_pct: number | null
  qtd_faturas: number
  qtd_contas: number
  qtd_gastos: number
}

export interface FaturaExportRow {
  referencia_fatura: string
  cartao: string
  arquivo: string
  qtd_transacoes: number
  total_compras: number
  total_estornos: number
  total_pagamentos: number
  valor_liquido: number
  importado_em: string
  autor_nome: string
  autor_email: string
}

export interface TransacaoExportRow {
  referencia_fatura: string
  cartao: string
  data: string
  estabelecimento: string
  titulo_original: string
  valor: number
  tipo: string
  categoria: string
  parcela_atual: number | null
  parcela_total: number | null
}

export interface ContaFixaExportRow {
  nome: string
  categoria: string
  dia_vencimento: number
  valor: number
  variavel: boolean
  mes_inicio: string
  autor_nome: string
  autor_email: string
}

export interface PagamentoContaExportRow {
  competencia: string
  conta_nome: string
  valor_pago: number
  autor_nome: string
  autor_email: string
}

export interface ReceitaExportRow {
  nome: string
  valor: number
  recorrente: boolean
  mes_inicio: string
  dia: number
  autor_nome: string
  autor_email: string
}

export interface GastoAvulsoExportRow {
  gasto_ref: string
  data: string
  descricao: string
  valor: number
  categoria: string
  metodo: string
  tem_divisao: boolean
  pagador_nome: string
  autor_nome: string
  autor_email: string
}

export interface DivisaoExportRow {
  gasto_ref: string
  data_gasto: string
  descricao_gasto: string
  pagador_nome: string
  participante_nome: string
  participante_email: string
  valor_parte: number
}

export interface AcertoExportRow {
  gasto_ref: string
  data_gasto: string
  descricao_gasto: string
  de_nome: string
  para_nome: string
  valor: number
  registrado_em: string
  autor_nome: string
  autor_email: string
}

export interface AReceberExportRow {
  cobranca_ref: string
  descricao: string
  contato_nome: string
  contato_email: string
  contato_telefone: string
  valor: number
  vencimento: string
  data_criacao: string
  origem_data: 'vencimento' | 'criacao' | 'nao_informada'
  observacoes: string
  origem: 'manual' | 'cartao'
  fatura_referencia: string
  transacao_titulo: string
  autor_nome: string
  autor_email: string
}

export interface RecebimentoExportRow {
  cobranca_ref: string
  descricao_cobranca: string
  contato_nome: string
  data_recebimento: string
  valor: number
  observacoes: string
  autor_nome: string
  autor_email: string
}

export interface MetadadosExportRow {
  escopo_tipo: string
  escopo_nome: string
  periodo_inicio: string
  periodo_fim: string
  gerado_em: string
  moeda: string
}

export const EXPORT_COLUMNS = {
  resumo: [
    'competencia',
    'receitas',
    'cartao',
    'contas_fixas',
    'gastos_avulsos',
    'saidas',
    'sobra',
    'comprometimento_pct',
    'qtd_faturas',
    'qtd_contas',
    'qtd_gastos',
  ],
  faturas: [
    'referencia_fatura',
    'cartao',
    'arquivo',
    'qtd_transacoes',
    'total_compras',
    'total_estornos',
    'total_pagamentos',
    'valor_liquido',
    'importado_em',
    'autor_nome',
    'autor_email',
  ],
  transacoes: [
    'referencia_fatura',
    'cartao',
    'data',
    'estabelecimento',
    'titulo_original',
    'valor',
    'tipo',
    'categoria',
    'parcela_atual',
    'parcela_total',
  ],
  contasFixas: [
    'nome',
    'categoria',
    'dia_vencimento',
    'valor',
    'variavel',
    'mes_inicio',
    'autor_nome',
    'autor_email',
  ],
  pagamentosContas: ['competencia', 'conta_nome', 'valor_pago', 'autor_nome', 'autor_email'],
  receitas: ['nome', 'valor', 'recorrente', 'mes_inicio', 'dia', 'autor_nome', 'autor_email'],
  gastosAvulsos: [
    'gasto_ref',
    'data',
    'descricao',
    'valor',
    'categoria',
    'metodo',
    'tem_divisao',
    'pagador_nome',
    'autor_nome',
    'autor_email',
  ],
  divisoes: [
    'gasto_ref',
    'data_gasto',
    'descricao_gasto',
    'pagador_nome',
    'participante_nome',
    'participante_email',
    'valor_parte',
  ],
  acertos: [
    'gasto_ref',
    'data_gasto',
    'descricao_gasto',
    'de_nome',
    'para_nome',
    'valor',
    'registrado_em',
    'autor_nome',
    'autor_email',
  ],
  aReceber: [
    'cobranca_ref',
    'descricao',
    'contato_nome',
    'contato_email',
    'contato_telefone',
    'valor',
    'vencimento',
    'data_criacao',
    'origem_data',
    'observacoes',
    'origem',
    'fatura_referencia',
    'transacao_titulo',
    'autor_nome',
    'autor_email',
  ],
  recebimentos: [
    'cobranca_ref',
    'descricao_cobranca',
    'contato_nome',
    'data_recebimento',
    'valor',
    'observacoes',
    'autor_nome',
    'autor_email',
  ],
  metadados: [
    'escopo_tipo',
    'escopo_nome',
    'periodo_inicio',
    'periodo_fim',
    'gerado_em',
    'moeda',
  ],
} as const

export interface ExportModel {
  resumo: ExportTable<ResumoExportRow>
  faturas: ExportTable<FaturaExportRow>
  transacoes: ExportTable<TransacaoExportRow>
  contasFixas: ExportTable<ContaFixaExportRow>
  pagamentosContas: ExportTable<PagamentoContaExportRow>
  receitas: ExportTable<ReceitaExportRow>
  gastosAvulsos: ExportTable<GastoAvulsoExportRow>
  divisoes: ExportTable<DivisaoExportRow>
  acertos: ExportTable<AcertoExportRow>
  aReceber: ExportTable<AReceberExportRow>
  recebimentos: ExportTable<RecebimentoExportRow>
  metadados: ExportTable<MetadadosExportRow>
  warnings: string[]
}
