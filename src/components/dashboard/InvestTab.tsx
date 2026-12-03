import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Coins,
  PiggyBank,
  RotateCcw,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatCurrency } from '../../utils/currency'
import {
  computeMonthSummary,
  currentMonth,
  monthsWithData,
  parseMoneyInput,
  type FinanceData,
} from '../../utils/monthPlan'
import {
  DEFAULT_INVESTMENT_PARAMS,
  MAX_MONEY,
  aggregateAnnual,
  finalStats,
  hasNegativeAppreciation,
  monthsToGoal,
  requiredCapital,
  requiredMonthly,
  sanitizeParams,
  simulate,
  type InvestmentMonth,
  type InvestmentParams,
} from '../../utils/investmentSimulator'

type PersonalDataStatus = 'ready' | 'shared' | 'loading'

interface InvestTabProps {
  uid: string
  personalData: FinanceData | null
  personalDataStatus: PersonalDataStatus
}

interface SimulatorForm {
  initial: string
  monthly: string
  years: string
  monthlyRate: string
  dividendYield: string
  reinvest: boolean
}

interface ScenarioConfig {
  key: string
  label: string
  monthlyRate: string
  dividendYield: string
}

const QUICK_GOALS = [100, 500, 1000, 2000, 5000]
const SLIDER_MAX = 20000
const DEFAULT_GOAL = 1000

const moneyFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

function moneyInput(value: number): string {
  return moneyFormatter.format(value)
}

function decimalInput(value: number): string {
  return String(value).replace('.', ',')
}

function parseDecimal(value: string): number {
  const text = value.trim()
  if (!text) return 0
  const normalized = text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : 0
}

function formFromParams(params: InvestmentParams): SimulatorForm {
  return {
    initial: moneyInput(params.initial),
    monthly: moneyInput(params.monthly),
    years: String(params.years),
    monthlyRate: decimalInput(params.monthlyRate),
    dividendYield: decimalInput(params.dividendYield),
    reinvest: params.reinvest,
  }
}

function storageKey(uid: string): string {
  return `controle-financeiro:simulator:${uid}`
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function readStoredParams(uid: string): InvestmentParams | null {
  try {
    const raw = localStorage.getItem(storageKey(uid))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<InvestmentParams> | null
    if (!parsed || typeof parsed !== 'object') return null

    return sanitizeParams({
      initial: numberOr(parsed.initial, DEFAULT_INVESTMENT_PARAMS.initial),
      monthly: numberOr(parsed.monthly, DEFAULT_INVESTMENT_PARAMS.monthly),
      years: numberOr(parsed.years, DEFAULT_INVESTMENT_PARAMS.years),
      monthlyRate: numberOr(parsed.monthlyRate, DEFAULT_INVESTMENT_PARAMS.monthlyRate),
      dividendYield: numberOr(parsed.dividendYield, DEFAULT_INVESTMENT_PARAMS.dividendYield),
      reinvest:
        typeof parsed.reinvest === 'boolean'
          ? parsed.reinvest
          : DEFAULT_INVESTMENT_PARAMS.reinvest,
    })
  } catch {
    return null
  }
}

function defaultScenarios(): ScenarioConfig[] {
  return [
    { key: 'conservador', label: 'Conservador', monthlyRate: '0,5', dividendYield: '0,4' },
    { key: 'moderado', label: 'Moderado', monthlyRate: '0,8', dividendYield: '0,7' },
    { key: 'otimista', label: 'Otimista', monthlyRate: '1,1', dividendYield: '1,0' },
  ]
}

function formatAxis(value: number): string {
  if (Math.abs(value) >= 1_000_000) {
    return `${(value / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`
  }
  if (Math.abs(value) < 1000) return String(Math.round(value))
  return `${(value / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k`
}

function monthLabel(row: InvestmentMonth): string {
  const monthOfYear = ((row.month - 1) % 12) + 1
  return `Ano ${row.year} · Mês ${String(monthOfYear).padStart(2, '0')}`
}

export function InvestTab({ uid, personalData, personalDataStatus }: InvestTabProps) {
  const [form, setForm] = useState<SimulatorForm>(() => {
    const stored = readStoredParams(uid)
    return formFromParams(stored ?? DEFAULT_INVESTMENT_PARAMS)
  })
  const [scenarios, setScenarios] = useState<ScenarioConfig[]>(() => defaultScenarios())
  const [goalInput, setGoalInput] = useState(() => moneyInput(DEFAULT_GOAL))
  const [viewMode, setViewMode] = useState<'annual' | 'monthly'>('annual')

  const params = useMemo<InvestmentParams>(
    () =>
      sanitizeParams({
        initial: parseMoneyInput(form.initial),
        monthly: parseMoneyInput(form.monthly),
        years: parseDecimal(form.years),
        monthlyRate: parseDecimal(form.monthlyRate),
        dividendYield: parseDecimal(form.dividendYield),
        reinvest: form.reinvest,
      }),
    [form],
  )

  useEffect(() => {
    try {
      localStorage.setItem(storageKey(uid), JSON.stringify(params))
    } catch {
      return
    }
  }, [params, uid])

  const rows = useMemo(() => simulate(params), [params])
  const stats = useMemo(() => finalStats(rows), [rows])
  const annualRows = useMemo(() => aggregateAnnual(rows), [rows])
  const negativeAppreciation = hasNegativeAppreciation(params)

  const tableRows = viewMode === 'annual' ? annualRows : rows

  const chartData = useMemo(
    () =>
      tableRows.map((row) => ({
        label: viewMode === 'annual' ? `Ano ${row.year}` : `Mês ${row.month}`,
        patrimonio: row.portfolio,
        investido: row.invested,
        ganhos: row.portfolio + row.cashDividends - row.invested,
      })),
    [tableRows, viewMode],
  )

  const parsedGoal = parseMoneyInput(goalInput)
  const goal = Number.isFinite(parsedGoal) ? Math.min(parsedGoal, MAX_MONEY) : 0
  const hasGoal = goal > 0

  const capitalNeeded = useMemo(
    () => requiredCapital(goal, params.dividendYield),
    [goal, params.dividendYield],
  )

  const goalMonth = useMemo(() => (goal > 0 ? monthsToGoal(rows, goal) : null), [rows, goal])
  const goalRow = goalMonth !== null ? rows[goalMonth - 1] : null

  const requiredContribution = useMemo(() => {
    if (capitalNeeded === null || capitalNeeded <= 0) return null
    return requiredMonthly(capitalNeeded, params)
  }, [capitalNeeded, params])

  const leftoverAverage = useMemo(() => {
    if (!personalData) return null

    const now = currentMonth()
    const summaries = monthsWithData(personalData)
      .filter((month) => month <= now)
      .map((month) => computeMonthSummary(month, personalData))
      .filter((summary) => summary.income > 0)

    if (summaries.length === 0) return null

    const total = summaries.reduce((sum, summary) => sum + summary.leftover, 0)
    const average = total / summaries.length
    return Number.isFinite(average) ? average : null
  }, [personalData])

  const canUseLeftover = leftoverAverage !== null && leftoverAverage > 0

  const leftoverHint = (() => {
    if (personalDataStatus === 'shared') return 'Disponível apenas no espaço Pessoal.'
    if (personalDataStatus === 'loading' || !personalData) {
      return 'Aguarde o carregamento dos dados do espaço Pessoal.'
    }
    if (leftoverAverage === null) return 'Sem meses com receitas cadastradas para calcular a média.'
    if (leftoverAverage <= 0) return 'A sobra média dos meses com receita não é positiva.'
    return `Média de ${formatCurrency(leftoverAverage)} por mês, considerando apenas meses com receita.`
  })()

  const scenarioResults = useMemo(
    () =>
      scenarios.map((scenario) => {
        const scenarioParams = sanitizeParams({
          ...params,
          monthlyRate: parseDecimal(scenario.monthlyRate),
          dividendYield: parseDecimal(scenario.dividendYield),
        })
        return {
          scenario,
          stats: finalStats(simulate(scenarioParams)),
        }
      }),
    [scenarios, params],
  )

  function updateField<K extends keyof SimulatorForm>(field: K, value: SimulatorForm[K]) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  function updateScenario(key: string, field: 'monthlyRate' | 'dividendYield', value: string) {
    setScenarios((current) =>
      current.map((scenario) => (scenario.key === key ? { ...scenario, [field]: value } : scenario)),
    )
  }

  function restoreDefaults() {
    setForm(formFromParams(DEFAULT_INVESTMENT_PARAMS))
    setScenarios(defaultScenarios())
    setGoalInput(moneyInput(DEFAULT_GOAL))
  }

  function useAverageLeftover() {
    if (leftoverAverage === null || leftoverAverage <= 0) return
    setForm((current) => ({ ...current, monthly: moneyInput(leftoverAverage) }))
  }

  const goalStatusLabel = !hasGoal
    ? 'Defina uma meta'
    : goalMonth !== null
      ? 'Meta atingida'
      : 'Meta não atingida'

  const goalBadgeClass = !hasGoal ? 'neutral' : goalMonth !== null ? 'hit' : 'miss'

  return (
    <div className="invest-tab">
      <section className="panel invest-intro">
        <div>
          <span className="eyebrow">Investir</span>
          <h2>Simulador de patrimônio e renda passiva</h2>
          <p className="invest-subtitle">
            Estime quanto seus aportes podem render ao longo do tempo, considerando juros
            compostos e dividendos. Ajuste os parâmetros e compare cenários.
          </p>
        </div>
        <button type="button" className="invest-reset" onClick={restoreDefaults}>
          <RotateCcw size={14} /> Restaurar padrão
        </button>
      </section>

      <div className="invest-layout">
        <section className="panel invest-params">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">Parâmetros</span>
              <h2>Seu plano</h2>
            </div>
          </div>

          <div className="invest-fields">
            <label className="invest-field">
              <span>Investimento inicial</span>
              <input
                type="text"
                inputMode="decimal"
                value={form.initial}
                onChange={(event) => updateField('initial', event.target.value)}
              />
            </label>

            <label className="invest-field">
              <span>Aporte mensal</span>
              <input
                type="text"
                inputMode="decimal"
                value={form.monthly}
                onChange={(event) => updateField('monthly', event.target.value)}
              />
            </label>

            <label className="invest-field wide">
              <span>Ajuste rápido do aporte</span>
              <input
                className="invest-slider"
                type="range"
                min={0}
                max={SLIDER_MAX}
                step={100}
                value={Math.min(params.monthly, SLIDER_MAX)}
                onChange={(event) => updateField('monthly', moneyInput(Number(event.target.value)))}
                aria-label="Ajuste rápido do aporte mensal"
              />
              <small>Arraste para ajustar até {formatCurrency(SLIDER_MAX)}.</small>
            </label>

            <label className="invest-field">
              <span>Prazo (anos)</span>
              <input
                type="text"
                inputMode="numeric"
                value={form.years}
                onChange={(event) => updateField('years', event.target.value)}
              />
              <small>De 1 a 40 anos.</small>
            </label>

            <label className="invest-field">
              <span>Rentabilidade mensal (%)</span>
              <input
                type="text"
                inputMode="decimal"
                value={form.monthlyRate}
                onChange={(event) => updateField('monthlyRate', event.target.value)}
              />
              <small>Retorno total mensal, incluindo valorização e dividendos.</small>
            </label>

            <label className="invest-field">
              <span>Dividend yield mensal (%)</span>
              <input
                type="text"
                inputMode="decimal"
                value={form.dividendYield}
                onChange={(event) => updateField('dividendYield', event.target.value)}
              />
              <small>Dividendos estimados por mês.</small>
            </label>

            <label className="invest-check">
              <input
                type="checkbox"
                checked={form.reinvest}
                onChange={(event) => updateField('reinvest', event.target.checked)}
              />
              Reinvestir os dividendos automaticamente
            </label>
          </div>

          <div className="invest-leftover">
            <button
              type="button"
              className="invest-leftover-button"
              onClick={useAverageLeftover}
              disabled={!canUseLeftover}
            >
              <Wallet size={15} /> Usar minha sobra média
            </button>
            <p className="invest-hint">{leftoverHint}</p>
          </div>

          {negativeAppreciation && (
            <div className="invest-warning" role="status">
              <AlertTriangle size={16} />
              <span>
                O dividend yield é maior que a rentabilidade mensal. Nesse cenário a valorização
                do patrimônio fica negativa; a simulação considera os dividendos informados.
              </span>
            </div>
          )}
        </section>

        <div className="invest-results">
          <section className="invest-cards" aria-label="Resultados da simulação">
            <article className="stat-card green">
              <div className="stat-top">
                <span>Patrimônio final</span>
                <TrendingUp size={18} />
              </div>
              <strong>{formatCurrency(stats.finalPortfolio)}</strong>
              <small>Saldo ao final do prazo</small>
            </article>

            <article className="stat-card blue">
              <div className="stat-top">
                <span>Total investido</span>
                <Wallet size={18} />
              </div>
              <strong>{formatCurrency(stats.totalInvested)}</strong>
              <small>Inicial + aportes</small>
            </article>

            <article className="stat-card orange">
              <div className="stat-top">
                <span>Ganhos totais</span>
                <Coins size={18} />
              </div>
              <strong>{formatCurrency(stats.totalGain)}</strong>
              <small>
                {stats.cashDividends > 0
                  ? `${formatCurrency(stats.cashDividends)} em dividendos no caixa`
                  : 'Valorização + dividendos reinvestidos'}
              </small>
            </article>

            <article className="stat-card purple">
              <div className="stat-top">
                <span>Renda passiva mensal</span>
                <PiggyBank size={18} />
              </div>
              <strong>{formatCurrency(stats.monthlyIncome)}</strong>
              <small>Com base no patrimônio final</small>
            </article>
          </section>

          <section className="panel invest-chart-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">Evolução</span>
                <h2>Patrimônio ao longo do tempo</h2>
              </div>
              <div className="invest-toggle" role="group" aria-label="Periodicidade do gráfico">
                <button
                  type="button"
                  className={viewMode === 'annual' ? 'active' : ''}
                  aria-pressed={viewMode === 'annual'}
                  onClick={() => setViewMode('annual')}
                >
                  Anual
                </button>
                <button
                  type="button"
                  className={viewMode === 'monthly' ? 'active' : ''}
                  aria-pressed={viewMode === 'monthly'}
                  onClick={() => setViewMode('monthly')}
                >
                  Mensal
                </button>
              </div>
            </div>

            <div className="invest-chart">
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={chartData} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8e4f0" />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    fontSize={12}
                    minTickGap={24}
                  />
                  <YAxis
                    width={54}
                    tickLine={false}
                    axisLine={false}
                    fontSize={11}
                    tickFormatter={(value) => formatAxis(Number(value))}
                  />
                  <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="patrimonio"
                    name="Patrimônio"
                    stroke="#1F6F54"
                    strokeWidth={2.5}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="investido"
                    name="Investido"
                    stroke="#2563eb"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="ganhos"
                    name="Ganhos"
                    stroke="#ea580c"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      </div>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">Detalhamento</span>
            <h2>Evolução {viewMode === 'annual' ? 'anual' : 'mensal'}</h2>
          </div>
        </div>

        <div className="table-scroll">
          <table className="cashflow-table invest-table">
            <thead>
              <tr>
                <th>Período</th>
                <th className="money">Patrimônio</th>
                <th className="money">Investido</th>
                <th className="money">Ganhos</th>
                <th className="money">Dividendos</th>
                <th className="money">Renda mensal</th>
              </tr>
            </thead>
            <tbody>
              {tableRows.map((row) => (
                <tr key={row.month}>
                  <td>{monthLabel(row)}</td>
                  <td className="money">{formatCurrency(row.portfolio)}</td>
                  <td className="money">{formatCurrency(row.invested)}</td>
                  <td className="money">
                    {formatCurrency(row.portfolio + row.cashDividends - row.invested)}
                  </td>
                  <td className="money">{formatCurrency(row.dividendsGenerated)}</td>
                  <td className="money">{formatCurrency(row.monthlyIncome)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel invest-goal">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">Renda passiva</span>
            <h2>Quanto preciso para viver de renda?</h2>
          </div>
          <span className={`invest-badge ${goalBadgeClass}`}>{goalStatusLabel}</span>
        </div>

        <div className="invest-goal-grid">
          <div>
            <label className="invest-field">
              <span>Renda mensal desejada</span>
              <input
                type="text"
                inputMode="decimal"
                value={goalInput}
                onChange={(event) => setGoalInput(event.target.value)}
              />
            </label>

            <div className="invest-goal-quick">
              {QUICK_GOALS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className="invest-goal-chip"
                  onClick={() => setGoalInput(moneyInput(value))}
                >
                  {formatCurrency(value)}
                </button>
              ))}
            </div>

            <p className="invest-hint">
              O cálculo usa o dividend yield informado nos parâmetros. Com yield zero não é
              possível estimar a renda passiva.
            </p>
          </div>

          <div className="invest-goal-result">
            <div className="invest-goal-item">
              <span>Capital necessário</span>
              <strong>
                {!hasGoal || capitalNeeded === null ? '—' : formatCurrency(capitalNeeded)}
              </strong>
            </div>

            <div className="invest-goal-item">
              <span>Renda estimada no prazo</span>
              <strong>{formatCurrency(stats.monthlyIncome)}</strong>
            </div>

            <div className={`invest-goal-item ${goalMonth !== null && hasGoal ? 'good' : 'bad'}`}>
              <span>Meta atingida em</span>
              <strong>{goalRow ? monthLabel(goalRow) : 'Não atingida no prazo'}</strong>
            </div>

            <div className="invest-goal-item">
              <span>Aporte mensal necessário</span>
              <strong>
                {!hasGoal
                  ? '—'
                  : capitalNeeded === null
                    ? 'Defina o dividend yield'
                    : requiredContribution === null
                      ? 'Inviável no prazo'
                      : formatCurrency(requiredContribution)}
              </strong>
            </div>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">Comparador</span>
            <h2>Cenários</h2>
          </div>
          <small className="invest-hint">
            Mesmo investimento inicial, aporte, prazo e reinvestimento.
          </small>
        </div>

        <div className="table-scroll">
          <table className="cashflow-table invest-table">
            <thead>
              <tr>
                <th>Cenário</th>
                <th>Rentabilidade (%)</th>
                <th>Dividend yield (%)</th>
                <th className="money">Patrimônio final</th>
                <th className="money">Renda mensal</th>
              </tr>
            </thead>
            <tbody>
              {scenarioResults.map(({ scenario, stats: scenarioStats }) => (
                <tr key={scenario.key}>
                  <td>
                    <strong>{scenario.label}</strong>
                  </td>
                  <td>
                    <input
                      className="invest-scenario-input"
                      type="text"
                      inputMode="decimal"
                      value={scenario.monthlyRate}
                      onChange={(event) =>
                        updateScenario(scenario.key, 'monthlyRate', event.target.value)
                      }
                      aria-label={`Rentabilidade mensal do cenário ${scenario.label}`}
                    />
                  </td>
                  <td>
                    <input
                      className="invest-scenario-input"
                      type="text"
                      inputMode="decimal"
                      value={scenario.dividendYield}
                      onChange={(event) =>
                        updateScenario(scenario.key, 'dividendYield', event.target.value)
                      }
                      aria-label={`Dividend yield mensal do cenário ${scenario.label}`}
                    />
                  </td>
                  <td className="money">{formatCurrency(scenarioStats.finalPortfolio)}</td>
                  <td className="money">{formatCurrency(scenarioStats.monthlyIncome)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="invest-disclaimer">
        <Target size={14} /> Simulação ilustrativa. Não considera impostos, taxas, inflação ou
        variação de mercado.
      </p>
    </div>
  )
}
