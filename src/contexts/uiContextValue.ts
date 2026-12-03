import { createContext } from 'react'
import type { Theme } from './uiTheme'

export type ToastType = 'success' | 'error' | 'info'

export interface ConfirmOptions {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
}

export interface Toast {
  id: number
  message: string
  type: ToastType
}

export interface UiContextValue {
  toast: (message: string, type?: ToastType) => void
  confirm: (options: ConfirmOptions) => Promise<boolean>
  theme: Theme
  toggleTheme: () => void
}

export const UiContext = createContext<UiContextValue | undefined>(undefined)
