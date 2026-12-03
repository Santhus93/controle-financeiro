import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import type { View } from '../components/dashboard/ViewTabs'
import { loadAllInvoices } from '../services/firestoreService'
import type { InvoiceSummary, SavedInvoice } from '../types/Invoice'
import type { Transaction } from '../types/Transaction'

interface UseInvoiceHistoryParams {
  user: { uid: string } | null
  root: string
  invoices: InvoiceSummary[]
  transactions: Transaction[]
  view: View
  cloudLoading: boolean
  onError: (cause: unknown) => void
}

interface HistoryKey {
  root: string
  invoices: InvoiceSummary[]
  transactions: Transaction[]
}

interface LoadedHistory {
  key: HistoryKey
  data: SavedInvoice[]
}

/**
 * Faturas completas (com lançamentos), usadas na previsão e no histórico.
 * Qualquer alteração em faturas, categorias ou troca de root invalida a cópia,
 * pois a "chave" dos dados muda e a cópia carregada deixa de corresponder.
 */
export function useInvoiceHistory({
  user,
  root,
  invoices,
  transactions,
  view,
  cloudLoading,
  onError,
}: UseInvoiceHistoryParams) {
  const historyKey = useMemo<HistoryKey>(
    () => ({ root, invoices, transactions }),
    [root, invoices, transactions],
  )

  const [loaded, setLoaded] = useState<LoadedHistory | null>(null)

  useEffect(() => {
    if (!user || !root || cloudLoading) return
    if (view !== 'month' && view !== 'history') return
    if (loaded && loaded.key === historyKey) return

    let cancelled = false

    loadAllInvoices(root)
      .then((data) => {
        if (!cancelled) setLoaded({ key: historyKey, data })
      })
      .catch((cause) => {
        if (!cancelled) onError(cause)
      })

    return () => {
      cancelled = true
    }
    // onError é recriado a cada render do Dashboard; mantê-lo fora evita
    // recarregar o histórico sem necessidade. A recarga continua disparando
    // pela mudança de historyKey (root, invoices, transactions).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, root, view, cloudLoading, historyKey, loaded])

  const allInvoices = loaded && loaded.key === historyKey ? loaded.data : null

  const setAllInvoices = useCallback<Dispatch<SetStateAction<SavedInvoice[] | null>>>(
    (value) => {
      setLoaded((current) => {
        const previous = current && current.key === historyKey ? current.data : null
        const next =
          typeof value === 'function'
            ? (value as (prev: SavedInvoice[] | null) => SavedInvoice[] | null)(previous)
            : value

        if (next === null) return null
        return { key: historyKey, data: next }
      })
    },
    [historyKey],
  )

  return { allInvoices, setAllInvoices }
}
