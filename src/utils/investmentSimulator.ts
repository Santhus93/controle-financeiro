export interface InvestmentParams {
  initial: number
  monthly: number
  years: number
  /** Rentabilidade total estimada por mês, em %. */
  monthlyRate: number
  /** Dividend yield mensal estimado, em %. */
  dividendYield: number
  reinvest: boolean
}

export interface InvestmentMonth {
  /** Mês sequencial da simulação, começando em 1. */
  month: number
  /** Ano da simulação, começando em 1. */
  year: number
  portfolio: number
  invested: number
  cashDividends: number
  dividendsGenerated: number
  monthlyIncome: number
}

export interface InvestmentStats {
  totalInvested: number
  finalPortfolio: number
  dividendsGenerated: number
  cashDividends: number
  totalGain: number
  monthlyIncome: number
}

export const MAX_SIMULATION_YEARS = 40
export const MAX_MONEY = 1_000_000_000_000

export const DEFAULT_INVESTMENT_PARAMS: InvestmentParams = {
  initial: 1000,
  monthly: 200,
  years: 10,
  monthlyRate: 0.8,
  dividendYield: 0.7,
  reinvest: true,
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/**
 * Normaliza os parâmetros do simulador.
 * Valores inválidos viram padrões seguros; nunca devolve NaN ou Infinity.
 */
export function sanitizeParams(input: Partial<InvestmentParams> | null | undefined): InvestmentParams {
  const source = input ?? {}

  return {
    initial: clamp(finiteOr(source.initial, 0), 0, MAX_MONEY),
    monthly: clamp(finiteOr(source.monthly, 0), 0, MAX_MONEY),
    years: clamp(Math.round(finiteOr(source.years, 1)), 1, MAX_SIMULATION_YEARS),
    monthlyRate: clamp(finiteOr(source.monthlyRate, 0), -100, 100),
    dividendYield: clamp(finiteOr(source.dividendYield, 0), 0, 100),
    reinvest: source.reinvest === true,
  }
}

/**
 * Simula mês a mês o patrimônio.
 *
 * - dividendos = saldo inicial do mês × dividendYield / 100;
 * - valorização = saldo inicial × (monthlyRate − dividendYield) / 100;
 * - com reinvestimento, os dividendos entram no patrimônio;
 * - sem reinvestimento, viram caixa (cashDividends);
 * - o aporte mensal entra ao final do mês.
 */
export function simulate(input: InvestmentParams): InvestmentMonth[] {
  const params = sanitizeParams(input)
  const totalMonths = params.years * 12

  let portfolio = params.initial
  let invested = params.initial
  let cashDividends = 0
  let dividendsGenerated = 0

  const rows: InvestmentMonth[] = []

  for (let month = 1; month <= totalMonths; month += 1) {
    const opening = portfolio
    const dividends = opening * (params.dividendYield / 100)
    const appreciation = opening * ((params.monthlyRate - params.dividendYield) / 100)

    portfolio = Math.max(
      0,
      opening + appreciation + (params.reinvest ? dividends : 0) + params.monthly,
    )
    invested += params.monthly
    dividendsGenerated += dividends
    if (!params.reinvest) cashDividends += dividends

    rows.push({
      month,
      year: Math.ceil(month / 12),
      portfolio,
      invested,
      cashDividends,
      dividendsGenerated,
      monthlyIncome: portfolio * (params.dividendYield / 100),
    })
  }

  return rows
}

export function finalStats(rows: InvestmentMonth[]): InvestmentStats {
  const last = rows.length > 0 ? rows[rows.length - 1] : null
  const finalPortfolio = last?.portfolio ?? 0
  const totalInvested = last?.invested ?? 0
  const cashDividends = last?.cashDividends ?? 0

  return {
    totalInvested,
    finalPortfolio,
    dividendsGenerated: last?.dividendsGenerated ?? 0,
    cashDividends,
    totalGain: finalPortfolio + cashDividends - totalInvested,
    monthlyIncome: last?.monthlyIncome ?? 0,
  }
}

/** Mantém apenas o último mês de cada ano (visão anual). */
export function aggregateAnnual(rows: InvestmentMonth[]): InvestmentMonth[] {
  const byYear = new Map<number, InvestmentMonth>()
  rows.forEach((row) => byYear.set(row.year, row))
  return Array.from(byYear.values())
}

/** Patrimônio necessário para gerar a renda passiva mensal desejada. */
export function requiredCapital(goalIncome: number, dividendYield: number): number | null {
  if (!Number.isFinite(goalIncome) || goalIncome < 0) return null
  if (!Number.isFinite(dividendYield) || dividendYield <= 0) return null

  const capital = goalIncome / (dividendYield / 100)
  return Number.isFinite(capital) ? capital : null
}

/** Primeiro mês em que a renda passiva atinge a meta, ou null. */
export function monthsToGoal(rows: InvestmentMonth[], goalIncome: number): number | null {
  if (!Number.isFinite(goalIncome) || goalIncome < 0) return null

  const row = rows.find((item) => item.monthlyIncome >= goalIncome)
  return row ? row.month : null
}

/**
 * Aporte mensal necessário para chegar ao patrimônio-alvo.
 * Usa busca binária; devolve null quando a meta é inválida ou inalcançável.
 */
export function requiredMonthly(target: number, input: InvestmentParams): number | null {
  if (!Number.isFinite(target) || target <= 0) return null

  const params = sanitizeParams(input)
  const finalPortfolioFor = (monthly: number): number => {
    const rows = simulate({ ...params, monthly })
    return rows.length > 0 ? rows[rows.length - 1].portfolio : 0
  }

  if (finalPortfolioFor(0) >= target) return 0

  let low = 0
  let high = Math.min(
    Math.max(1, target / Math.max(params.years * 12, 1)),
    MAX_MONEY,
  )
  let attempts = 0

  while (finalPortfolioFor(high) < target && attempts < 60) {
    high = Math.min(high * 2, MAX_MONEY)
    attempts += 1
    if (high >= MAX_MONEY) break
  }

  if (finalPortfolioFor(high) < target) return null

  for (let step = 0; step < 60; step += 1) {
    const middle = (low + high) / 2
    if (!Number.isFinite(middle)) return null
    if (finalPortfolioFor(middle) >= target) high = middle
    else low = middle
  }

  const result = Math.min(Math.ceil(high * 100) / 100, MAX_MONEY)
  return Number.isFinite(result) ? result : null
}

/** true quando os dividendos superam a rentabilidade total (valorização negativa). */
export function hasNegativeAppreciation(input: InvestmentParams): boolean {
  const params = sanitizeParams(input)
  return params.dividendYield > params.monthlyRate
}
