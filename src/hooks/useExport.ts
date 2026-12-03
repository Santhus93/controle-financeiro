import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { loadInvoice } from '../services/firestoreService'
import type { ExportModel, ExportOptions } from '../types/Export'
import type { Bill, BillPayment, Expense, Income } from '../types/Finance'
import type { InvoiceSummary, SavedInvoice } from '../types/Invoice'
import type { Receivable, ReceivablePayment } from '../types/Receivable'
import type { Settlement } from '../types/Settlement'
import type { SpaceMember } from '../types/Space'
import { getErrorMessage } from '../utils/errors'
import {
  ExportCancelledError,
  ExportInvoiceLoadError,
  loadExportInvoices,
  selectInvoicesForPeriod,
} from '../utils/exportLoader'
import { buildExportModel, validateExportPeriod } from '../utils/exportModel'

export type ExportStatus = 'idle' | 'loading' | 'organizing' | 'ready' | 'error'
export type ExportPhase = 'loading' | 'organizing' | 'ready'

export interface ExportProgress {
  phase: ExportPhase
  completed: number
  total: number
}

export interface UseExportParams {
  root: string
  scopeType: NonNullable<ExportOptions['scopeType']>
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
}

export function useExport(params: UseExportParams) {
  const [status, setStatus] = useState<ExportStatus>('idle')
  const [progress, setProgress] = useState<ExportProgress | null>(null)
  const [error, setError] = useState('')
  const [preparedModel, setPreparedModel] = useState<ExportModel | null>(null)

  const paramsRef = useRef(params)
  const generationRef = useRef(0)
  const controllerRef = useRef<AbortController | null>(null)
  const mountedRef = useRef(true)

  useLayoutEffect(() => {
    paramsRef.current = params
  })

  useLayoutEffect(() => {
    mountedRef.current = true

    return () => {
      mountedRef.current = false
      generationRef.current += 1
      controllerRef.current?.abort()
      controllerRef.current = null
    }
  }, [])

  const cancelExport = useCallback(() => {
    generationRef.current += 1
    controllerRef.current?.abort()
    controllerRef.current = null
    setStatus('idle')
    setProgress(null)
    setError('')
    setPreparedModel(null)
  }, [])

  const resetExport = cancelExport

  const prepareExport = useCallback(async (startMonth: string, endMonth: string) => {
    const snapshot = paramsRef.current
    const generation = generationRef.current + 1
    generationRef.current = generation

    controllerRef.current?.abort()
    controllerRef.current = null

    setPreparedModel(null)
    setError('')
    setProgress(null)

    const validation = validateExportPeriod(startMonth, endMonth)

    if (!validation.valid) {
      setStatus('error')
      setError(validation.message)
      return
    }

    if (!snapshot.root) {
      setStatus('error')
      setError('Não foi possível identificar o escopo ativo. Tente novamente.')
      return
    }

    const controller = new AbortController()
    controllerRef.current = controller

    const isCurrent = () =>
      mountedRef.current &&
      generationRef.current === generation &&
      paramsRef.current.root === snapshot.root

    const periodInvoices = selectInvoicesForPeriod(
      snapshot.invoices,
      startMonth,
      endMonth,
    )

    try {
      let savedInvoices: SavedInvoice[] = []

      if (periodInvoices.length > 0) {
        setStatus('loading')
        setProgress({ phase: 'loading', completed: 0, total: periodInvoices.length })

        savedInvoices = await loadExportInvoices(
          periodInvoices,
          (invoice) => loadInvoice(snapshot.root, invoice.id),
          {
            signal: controller.signal,
            isCurrent,
            onProgress: (completed, total) => {
              if (isCurrent()) {
                setProgress({ phase: 'loading', completed, total })
              }
            },
          },
        )
      } else {
        setStatus('organizing')
        setProgress({ phase: 'organizing', completed: 0, total: 0 })
      }

      if (!isCurrent()) return

      setStatus('organizing')
      setProgress({
        phase: 'organizing',
        completed: periodInvoices.length,
        total: periodInvoices.length,
      })

      await new Promise<void>((resolve) => setTimeout(resolve, 0))
      if (!isCurrent()) return

      const model = buildExportModel(
        {
          invoices: snapshot.invoices,
          savedInvoices,
          bills: snapshot.bills,
          billPayments: snapshot.payments,
          incomes: snapshot.incomes,
          expenses: snapshot.expenses,
          settlements: snapshot.settlements,
          receivables: snapshot.receivables,
          receivablePayments: snapshot.receivablePayments,
          members: snapshot.members,
        },
        startMonth,
        endMonth,
        {
          scopeType: snapshot.scopeType,
          scopeName: snapshot.scopeName,
          generatedAt: new Date().toISOString(),
        },
      )

      if (!isCurrent()) return

      setPreparedModel(model)
      setStatus('ready')
      setProgress({
        phase: 'ready',
        completed: periodInvoices.length,
        total: periodInvoices.length,
      })
    } catch (cause) {
      if (cause instanceof ExportCancelledError || !isCurrent()) return

      setPreparedModel(null)
      setProgress(null)
      setStatus('error')
      setError(
        cause instanceof ExportInvoiceLoadError
          ? cause.message
          : getErrorMessage(cause),
      )
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null
    }
  }, [])

  return {
    status,
    progress,
    error,
    preparedModel,
    prepareExport,
    cancelExport,
    resetExport,
  }
}
