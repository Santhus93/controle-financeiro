import { describe, expect, it } from 'vitest'
import type { InvoiceSummary, SavedInvoice } from '../types/Invoice'
import {
  ExportCancelledError,
  ExportInvoiceLoadError,
  loadExportInvoices,
  selectInvoicesForPeriod,
} from './exportLoader'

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
    ...overrides,
  }
}

function makeSaved(invoice: InvoiceSummary): SavedInvoice {
  return { ...invoice, transactions: [] }
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

function makeInvoices(count: number): InvoiceSummary[] {
  return Array.from({ length: count }, (_, index) =>
    makeInvoice({
      id: `inv-${index + 1}`,
      card: `Cartão ${index + 1}`,
    }),
  )
}

describe('selectInvoicesForPeriod', () => {
  it('seleciona somente faturas dentro do período inclusivo', () => {
    const invoices = [
      makeInvoice({ id: 'inv-1', referenceMonth: '2023-12' }),
      makeInvoice({ id: 'inv-2', referenceMonth: '2024-01' }),
      makeInvoice({ id: 'inv-3', referenceMonth: '2024-02' }),
      makeInvoice({ id: 'inv-4', referenceMonth: '2024-03' }),
      makeInvoice({ id: 'inv-5', referenceMonth: '2024-04' }),
    ]

    expect(
      selectInvoicesForPeriod(invoices, '2024-01', '2024-03').map(
        (invoice) => invoice.referenceMonth,
      ),
    ).toEqual(['2024-01', '2024-02', '2024-03'])
  })
})

describe('loadExportInvoices', () => {
  it('respeita a concorrência máxima de 3', async () => {
    const invoices = makeInvoices(8)
    let active = 0
    let maxActive = 0
    const releases: Array<() => void> = []

    const load = (invoice: InvoiceSummary) =>
      new Promise<SavedInvoice>((resolve) => {
        active += 1
        maxActive = Math.max(maxActive, active)
        releases.push(() => {
          active -= 1
          resolve(makeSaved(invoice))
        })
      })

    const promise = loadExportInvoices(invoices, load)
    await flush()

    expect(maxActive).toBe(3)

    while (releases.length > 0) {
      releases.shift()?.()
      await flush()
    }

    await expect(promise).resolves.toHaveLength(8)
    expect(maxActive).toBe(3)
  })

  it('atualiza o progresso somente com faturas concluídas', async () => {
    const progress: string[] = []

    const result = await loadExportInvoices(
      makeInvoices(3),
      async (invoice) => makeSaved(invoice),
      {
        concurrency: 1,
        onProgress: (completed, total) => progress.push(`${completed}/${total}`),
      },
    )

    expect(result).toHaveLength(3)
    expect(progress).toEqual(['1/3', '2/3', '3/3'])
  })

  it('cancela durante o carregamento e ignora a resposta tardia', async () => {
    const invoice = makeInvoice()
    const controller = new AbortController()
    let release: (() => void) | undefined

    const promise = loadExportInvoices(
      [invoice],
      () =>
        new Promise<SavedInvoice>((resolve) => {
          release = () => resolve(makeSaved(invoice))
        }),
      { signal: controller.signal },
    )

    await flush()
    controller.abort()
    release?.()

    await expect(promise).rejects.toBeInstanceOf(ExportCancelledError)
  })

  it('cancela antes de iniciar qualquer carregamento', async () => {
    const invoice = makeInvoice()
    const controller = new AbortController()
    let called = false
    controller.abort()

    await expect(
      loadExportInvoices(
        [invoice],
        async () => {
          called = true
          return makeSaved(invoice)
        },
        { signal: controller.signal },
      ),
    ).rejects.toBeInstanceOf(ExportCancelledError)

    expect(called).toBe(false)
  })

  it('invalida o resultado quando o escopo muda durante a carga', async () => {
    const invoice = makeInvoice()
    let current = true
    let release: (() => void) | undefined

    const promise = loadExportInvoices(
      [invoice],
      () =>
        new Promise<SavedInvoice>((resolve) => {
          release = () => resolve(makeSaved(invoice))
        }),
      { isCurrent: () => current },
    )

    await flush()
    current = false
    release?.()

    await expect(promise).rejects.toBeInstanceOf(ExportCancelledError)
  })

  it('não devolve modelo parcial quando uma fatura falha', async () => {
    const invoices = makeInvoices(3)
    const progress: string[] = []
    let failure: unknown

    try {
      await loadExportInvoices(
        invoices,
        async (invoice) => {
          if (invoice.id === 'inv-2') {
            await flush()
            throw new Error('falha simulada')
          }
          return makeSaved(invoice)
        },
        {
          concurrency: 1,
          onProgress: (completed) => progress.push(`inv-${completed}`),
        },
      )
    } catch (cause) {
      failure = cause
    }

    expect(failure).toBeInstanceOf(ExportInvoiceLoadError)
    expect((failure as ExportInvoiceLoadError).invoice.id).toBe('inv-2')
    expect(progress).toEqual(['inv-1'])
  })

  it('conclui com zero faturas sem chamar o carregador', async () => {
    let called = false

    const result = await loadExportInvoices([], async (invoice) => {
      called = true
      return makeSaved(invoice)
    })

    expect(result).toEqual([])
    expect(called).toBe(false)
  })
})
