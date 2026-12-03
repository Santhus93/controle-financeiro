import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Download, FileSpreadsheet, LoaderCircle, X } from 'lucide-react'
import { useExport } from '../../hooks/useExport'
import type { ExportFormat, ExportModel } from '../../types/Export'
import type { Bill, BillPayment, Expense, Income } from '../../types/Finance'
import type { InvoiceSummary } from '../../types/Invoice'
import type { Receivable, ReceivablePayment } from '../../types/Receivable'
import type { Settlement } from '../../types/Settlement'
import type { SpaceMember } from '../../types/Space'
import { selectInvoicesForPeriod } from '../../utils/exportLoader'
import { validateExportPeriod } from '../../utils/exportModel'
import { addMonths, formatMonthLabel } from '../../utils/invoiceReference'
import { currentMonth } from '../../utils/monthPlan'

interface ExportDialogProps {
  root: string
  scopeType: 'personal' | 'space'
  scopeName: string
  invoices: InvoiceSummary[]
  bills: Bill[]
  payments: BillPayment[]
  incomes: Income[]
  expenses: Expense[]
  settlements: Settlement[]
  receivables: Receivable[]
  receivablePayments: ReceivablePayment[]
  members: SpaceMember[]
  onClose: () => void
}

type ExportGroupKey = Exclude<keyof ExportModel, 'warnings'>

const EXPORT_GROUPS: Array<{ key: ExportGroupKey; label: string }> = [
  { key: 'resumo', label: 'Resumo mensal' },
  { key: 'faturas', label: 'Faturas' },
  { key: 'transacoes', label: 'Transações' },
  { key: 'contasFixas', label: 'Contas fixas' },
  { key: 'pagamentosContas', label: 'Pagamentos de contas' },
  { key: 'receitas', label: 'Receitas' },
  { key: 'gastosAvulsos', label: 'Gastos avulsos' },
  { key: 'divisoes', label: 'Divisões' },
  { key: 'acertos', label: 'Acertos' },
  { key: 'aReceber', label: 'A receber' },
  { key: 'recebimentos', label: 'Recebimentos' },
]

function groupRowCount(model: ExportModel, key: ExportGroupKey): number {
  return model[key].rows.length
}

export function ExportDialog({
  root,
  scopeType,
  scopeName,
  invoices,
  bills,
  payments,
  incomes,
  expenses,
  settlements,
  receivables,
  receivablePayments,
  members,
  onClose,
}: ExportDialogProps) {
  const [startMonth, setStartMonth] = useState(() => addMonths(currentMonth(), -11))
  const [endMonth, setEndMonth] = useState(() => currentMonth())
  const [format, setFormat] = useState<ExportFormat>('xlsx')

  const {
    status,
    progress,
    error,
    preparedModel,
    prepareExport,
    cancelExport,
    resetExport,
  } = useExport({
    root,
    scopeType,
    scopeName,
    invoices,
    bills,
    payments,
    incomes,
    expenses,
    settlements,
    receivables,
    receivablePayments,
    members,
  })

  const validation = validateExportPeriod(startMonth, endMonth)
  const busy = status === 'loading' || status === 'organizing'

  const periodInvoiceCount = validation.valid
    ? selectInvoicesForPeriod(invoices, startMonth, endMonth).length
    : 0

  const totalRows = useMemo(
    () =>
      preparedModel
        ? EXPORT_GROUPS.reduce(
            (total, group) => total + groupRowCount(preparedModel, group.key),
            0,
          )
        : 0,
    [preparedModel],
  )

  const handleClose = useCallback(() => {
    cancelExport()
    onClose()
  }, [cancelExport, onClose])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handleClose()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleClose])

  const handlePeriodChange = (setter: (value: string) => void, value: string) => {
    setter(value)
    resetExport()
  }

  const handleFormatChange = (next: ExportFormat) => {
    setFormat(next)
    resetExport()
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    void prepareExport(startMonth, endMonth)
  }

  const loadingPercent =
    progress?.phase === 'loading' && progress.total > 0
      ? Math.min(99, Math.round((progress.completed / progress.total) * 100))
      : 0

  return (
    <div className="export-dialog-backdrop" role="presentation" onClick={handleClose}>
      <form
        className="export-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-dialog-title"
        aria-busy={busy}
        onClick={(event) => event.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <header>
          <div>
            <h2 id="export-dialog-title">Exportar dados</h2>
            <p>Prepare o período e o formato da exportação do escopo ativo.</p>
          </div>
          <button
            type="button"
            className="export-dialog-close"
            aria-label="Fechar"
            onClick={handleClose}
          >
            <X size={16} />
          </button>
        </header>

        <div className="export-scope">
          <div>
            <span>Escopo</span>
            <strong>{scopeName}</strong>
          </div>
          <small>{scopeType === 'space' ? 'Espaço compartilhado' : 'Pessoal'}</small>
        </div>

        <div className="export-period">
          <label className="export-field">
            <span>Mês inicial</span>
            <input
              type="month"
              value={startMonth}
              onChange={(event) => handlePeriodChange(setStartMonth, event.target.value)}
              disabled={busy}
              autoFocus
            />
          </label>
          <label className="export-field">
            <span>Mês final</span>
            <input
              type="month"
              value={endMonth}
              onChange={(event) => handlePeriodChange(setEndMonth, event.target.value)}
              disabled={busy}
            />
          </label>
        </div>

        {validation.valid ? (
          <p className="export-hint">
            Período inclusivo de {formatMonthLabel(startMonth)} a{' '}
            {formatMonthLabel(endMonth)}. {periodInvoiceCount} fatura(s) no período. Máximo
            de 36 meses.
          </p>
        ) : (
          <p className="export-validation" role="alert">
            {validation.message}
          </p>
        )}

        <fieldset className="export-format">
          <legend>Formato</legend>
          <label
            className={`export-format-option${format === 'xlsx' ? ' selected' : ''}`}
          >
            <input
              type="radio"
              name="export-format"
              value="xlsx"
              checked={format === 'xlsx'}
              onChange={() => handleFormatChange('xlsx')}
              disabled={busy}
            />
            <FileSpreadsheet size={15} />
            <span>Excel (.xlsx)</span>
          </label>
          <label
            className={`export-format-option${format === 'zip-csv' ? ' selected' : ''}`}
          >
            <input
              type="radio"
              name="export-format"
              value="zip-csv"
              checked={format === 'zip-csv'}
              onChange={() => handleFormatChange('zip-csv')}
              disabled={busy}
            />
            <Download size={15} />
            <span>CSV (.zip)</span>
          </label>
        </fieldset>

        <div className="export-groups">
          <span>Conteúdo</span>
          <ul>
            {EXPORT_GROUPS.map((group) => (
              <li key={group.key} className="export-group-item">
                <span>{group.label}</span>
                <strong>
                  {preparedModel ? groupRowCount(preparedModel, group.key) : 'Incluído'}
                </strong>
              </li>
            ))}
          </ul>
        </div>

        {status === 'loading' && progress && (
          <div className="export-progress" role="status" aria-live="polite">
            <div className="export-progress-head">
              <span>
                Carregando faturas {progress.completed} de {progress.total}
              </span>
              <strong>{loadingPercent}%</strong>
            </div>
            <div
              className="export-progress-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={loadingPercent}
            >
              <div
                className="export-progress-fill"
                style={{ width: `${loadingPercent}%` }}
              />
            </div>
          </div>
        )}

        {status === 'organizing' && (
          <div className="export-progress" role="status" aria-live="polite">
            <span className="export-progress-label">
              <LoaderCircle className="spin" size={14} /> Organizando os dados...
            </span>
          </div>
        )}

        {status === 'ready' && preparedModel && (
          <div className="export-summary" role="status">
            <strong>Exportação preparada.</strong>
            <span>
              {formatMonthLabel(startMonth)} a {formatMonthLabel(endMonth)} ·{' '}
              {periodInvoiceCount} fatura(s) · {totalRows} linha(s) ·{' '}
              {preparedModel.warnings.length} aviso(s). Formato:{' '}
              {format === 'xlsx' ? 'Excel (.xlsx)' : 'CSV (.zip)'}.
            </span>
            {preparedModel.warnings.length > 0 && (
              <ul className="export-warnings">
                {preparedModel.warnings.map((warning, index) => (
                  <li key={`${warning}-${index}`}>{warning}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {error && (
          <div className="export-error" role="alert">
            {error}
          </div>
        )}

        <p className="export-note">Download disponível no próximo lote.</p>

        <div className="export-dialog-actions">
          <button type="button" onClick={busy ? cancelExport : handleClose}>
            {busy ? 'Cancelar preparação' : 'Cancelar'}
          </button>
          <button
            type="submit"
            className="primary"
            disabled={!validation.valid || busy || status === 'ready'}
          >
            {busy && <LoaderCircle className="spin" size={14} />}
            {busy
              ? 'Preparando...'
              : status === 'ready'
                ? 'Preparado'
                : 'Preparar exportação'}
          </button>
        </div>
      </form>
    </div>
  )
}
