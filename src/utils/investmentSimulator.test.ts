import { describe, expect, it } from 'vitest'
import {
  aggregateAnnual,
  finalStats,
  hasNegativeAppreciation,
  monthsToGoal,
  requiredCapital,
  requiredMonthly,
  sanitizeParams,
  simulate,
  type InvestmentParams,
  type InvestmentMonth,
} from './investmentSimulator'

function makeParams(overrides: Partial<InvestmentParams> = {}): InvestmentParams {
  return {
    initial: 0,
    monthly: 0,
    years: 1,
    monthlyRate: 0,
    dividendYield: 0,
    reinvest: true,
    ...overrides,
  }
}

function lastRow(rows: InvestmentMonth[]): InvestmentMonth {
  return rows[rows.length - 1]
}

describe('investmentSimulator', () => {
  it('mantém o patrimônio sem rendimento e sem aportes', () => {
    const rows = simulate(makeParams({ initial: 1000 }))
    expect(lastRow(rows).portfolio).toBeCloseTo(1000, 6)
    expect(finalStats(rows).totalInvested).toBeCloseTo(1000, 6)
  })

  it('soma os aportes mensais sem rendimento', () => {
    const rows = simulate(makeParams({ monthly: 100 }))
    expect(lastRow(rows).portfolio).toBeCloseTo(1200, 6)
    expect(finalStats(rows).totalInvested).toBeCloseTo(1200, 6)
  })

  it('aplica juros compostos conforme a fórmula fechada', () => {
    const rows = simulate(makeParams({ initial: 1000, monthlyRate: 1 }))
    const expected = 1000 * Math.pow(1.01, 12)
    expect(lastRow(rows).portfolio).toBeCloseTo(expected, 6)
  })

  it('aumenta o patrimônio quando os dividendos são reinvestidos', () => {
    const params = makeParams({ initial: 1000, monthlyRate: 1, dividendYield: 1 })
    const withReinvest = simulate({ ...params, reinvest: true })
    const withoutReinvest = simulate({ ...params, reinvest: false })

    expect(lastRow(withReinvest).portfolio).toBeGreaterThan(1000)
    expect(lastRow(withReinvest).portfolio).toBeGreaterThan(lastRow(withoutReinvest).portfolio)
    expect(lastRow(withReinvest).cashDividends).toBe(0)
  })

  it('acumula dividendos em caixa quando não há reinvestimento', () => {
    const rows = simulate(
      makeParams({ initial: 1000, monthlyRate: 1, dividendYield: 1, reinvest: false }),
    )

    expect(lastRow(rows).portfolio).toBeCloseTo(1000, 6)
    expect(lastRow(rows).cashDividends).toBeCloseTo(120, 6)
    expect(lastRow(rows).dividendsGenerated).toBeCloseTo(120, 6)
  })

  it('calcula os ganhos totais somando caixa e descontando o investido', () => {
    const rows = simulate(
      makeParams({ initial: 1000, monthlyRate: 1, dividendYield: 1, reinvest: false }),
    )
    const stats = finalStats(rows)

    expect(stats.totalGain).toBeCloseTo(120, 6)
    expect(stats.totalGain).toBeCloseTo(
      stats.finalPortfolio + stats.cashDividends - stats.totalInvested,
      6,
    )
  })

  it('não calcula capital necessário com dividend yield zero', () => {
    expect(requiredCapital(500, 0)).toBeNull()
    expect(requiredCapital(-100, 1)).toBeNull()
    expect(requiredCapital(500, 0.5)).toBeCloseTo(100_000, 6)
  })

  it('encontra o mês em que a meta de renda passiva é atingida', () => {
    const rows = simulate(
      makeParams({ monthly: 1000, monthlyRate: 0, dividendYield: 1, reinvest: true }),
    )
    expect(monthsToGoal(rows, 100)).toBe(10)
  })

  it('retorna null quando a meta de renda não é atingida no prazo', () => {
    const rows = simulate(makeParams({ initial: 1000, monthlyRate: 1 }))
    expect(monthsToGoal(rows, 1_000_000_000)).toBeNull()
  })

  it('calcula o aporte mensal necessário para um patrimônio-alvo', () => {
    const params = makeParams({ years: 1 })
    const required = requiredMonthly(5000, params)

    expect(required).not.toBeNull()
    expect(required as number).toBeCloseTo(5000 / 12, 2)
    expect(lastRow(simulate({ ...params, monthly: required as number })).portfolio).toBeGreaterThanOrEqual(5000)
  })

  it('sinaliza valorização negativa quando o dividend yield supera a rentabilidade', () => {
    const params = makeParams({ initial: 1000, dividendYield: 1, reinvest: false })
    expect(hasNegativeAppreciation(params)).toBe(true)

    const rows = simulate(params)
    expect(lastRow(rows).portfolio).toBeLessThan(1000)
  })

  it('normaliza entradas negativas sem gerar valores impossíveis', () => {
    const params = sanitizeParams({
      initial: -100,
      monthly: -50,
      years: -3,
      monthlyRate: -5,
      dividendYield: -1,
      reinvest: false,
    })

    expect(params.initial).toBe(0)
    expect(params.monthly).toBe(0)
    expect(params.years).toBe(1)
    expect(params.dividendYield).toBe(0)

    const rows = simulate(params)
    expect(rows).toHaveLength(12)
    rows.forEach((row) => expect(row.portfolio).toBeGreaterThanOrEqual(0))
  })

  it('protege contra NaN e Infinity', () => {
    const params = sanitizeParams({
      initial: Number.NaN,
      monthly: Number.POSITIVE_INFINITY,
      years: Number.NaN,
      monthlyRate: Number.POSITIVE_INFINITY,
      dividendYield: Number.NEGATIVE_INFINITY,
      reinvest: true,
    })

    expect(params.initial).toBe(0)
    expect(params.monthly).toBe(0)
    expect(params.years).toBe(1)
    expect(params.monthlyRate).toBe(0)
    expect(params.dividendYield).toBe(0)

    const stats = finalStats(simulate(params))
    Object.values(stats).forEach((value) => expect(Number.isFinite(value)).toBe(true))
  })

  it('gera 12 meses para um ano de simulação', () => {
    expect(simulate(makeParams({ years: 1 }))).toHaveLength(12)
  })

  it('gera 480 meses para 40 anos de simulação', () => {
    const rows = simulate(makeParams({ years: 40, monthlyRate: 1 }))
    expect(rows).toHaveLength(480)
    expect(lastRow(rows).year).toBe(40)
  })

  it('agrega a visão anual no último mês de cada ano', () => {
    const rows = simulate(makeParams({ years: 10, monthlyRate: 1 }))
    const annual = aggregateAnnual(rows)

    expect(annual).toHaveLength(10)
    expect(annual[0].month).toBe(12)
    expect(annual[9].month).toBe(120)
  })

  it('não contabiliza os dividendos duas vezes quando reinvestidos', () => {
    const stats = finalStats(
      simulate(makeParams({ initial: 1000, monthlyRate: 1, dividendYield: 1, reinvest: true })),
    )

    expect(stats.cashDividends).toBe(0)
    expect(stats.dividendsGenerated).toBeGreaterThan(0)
    expect(stats.totalGain).toBeCloseTo(stats.finalPortfolio - stats.totalInvested, 6)
  })
})
