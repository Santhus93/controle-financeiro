import type { InvoiceSummary, SavedInvoice } from '../types/Invoice'

export const EXPORT_LOAD_CONCURRENCY = 3

export class ExportCancelledError extends Error {
  constructor() {
    super('Exportação cancelada.')
    this.name = 'ExportCancelledError'
  }
}

export class ExportInvoiceLoadError extends Error {
  readonly invoice: InvoiceSummary

  constructor(invoice: InvoiceSummary) {
    const label = invoice.card
      ? `${invoice.referenceMonth} (${invoice.card})`
      : invoice.referenceMonth
    super(`Não foi possível carregar a fatura de ${label}. Tente novamente.`)
    this.name = 'ExportInvoiceLoadError'
    this.invoice = invoice
  }
}

export interface ExportLoadOptions {
  concurrency?: number
  signal?: AbortSignal
  isCurrent?: () => boolean
  onProgress?: (completed: number, total: number, invoice: InvoiceSummary) => void
}

export function selectInvoicesForPeriod(
  invoices: InvoiceSummary[],
  startMonth: string,
  endMonth: string,
): InvoiceSummary[] {
  return invoices
    .filter(
      (invoice) =>
        invoice.referenceMonth >= startMonth && invoice.referenceMonth <= endMonth,
    )
    .sort((a, b) => {
      if (a.referenceMonth !== b.referenceMonth) {
        return a.referenceMonth.localeCompare(b.referenceMonth)
      }
      if (a.card !== b.card) return a.card.localeCompare(b.card, 'pt-BR')
      return a.id.localeCompare(b.id)
    })
}

export async function loadExportInvoices(
  invoices: InvoiceSummary[],
  loadInvoice: (invoice: InvoiceSummary) => Promise<SavedInvoice>,
  options: ExportLoadOptions = {},
): Promise<SavedInvoice[]> {
  const controller = new AbortController()
  const abortFromOutside = () => controller.abort()

  if (options.signal) {
    if (options.signal.aborted) controller.abort()
    else options.signal.addEventListener('abort', abortFromOutside, { once: true })
  }

  const cleanup = () => options.signal?.removeEventListener('abort', abortFromOutside)
  const isCancelled = () => controller.signal.aborted || options.isCurrent?.() === false

  if (isCancelled()) {
    cleanup()
    throw new ExportCancelledError()
  }

  if (invoices.length === 0) {
    cleanup()
    return []
  }

  const concurrency = Math.min(
    EXPORT_LOAD_CONCURRENCY,
    Math.max(1, Math.floor(options.concurrency ?? EXPORT_LOAD_CONCURRENCY)),
  )
  const results: Array<SavedInvoice | undefined> = new Array(invoices.length)
  let nextIndex = 0
  let completed = 0

  const worker = async () => {
    for (;;) {
      if (isCancelled()) throw new ExportCancelledError()

      const index = nextIndex
      nextIndex += 1

      if (index >= invoices.length) return

      const invoice = invoices[index]
      let loaded: SavedInvoice

      try {
        loaded = await loadInvoice(invoice)
      } catch (cause) {
        if (cause instanceof ExportCancelledError || isCancelled()) {
          throw new ExportCancelledError()
        }
        throw new ExportInvoiceLoadError(invoice)
      }

      if (isCancelled()) throw new ExportCancelledError()
      if (loaded.id !== invoice.id) throw new ExportInvoiceLoadError(invoice)

      results[index] = loaded
      completed += 1
      options.onProgress?.(completed, invoices.length, invoice)
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, invoices.length) },
    () => worker(),
  )

  try {
    await Promise.all(workers)
  } catch (cause) {
    controller.abort()
    throw cause
  } finally {
    cleanup()
  }

  return results.filter((item): item is SavedInvoice => item !== undefined)
}
