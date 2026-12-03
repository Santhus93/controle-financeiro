import { createContext } from 'react'
import type { User } from 'firebase/auth'

export interface AuthContextValue {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  /** Recarrega o usuário do Firebase e devolve se o e-mail já foi confirmado. */
  refreshUser: () => Promise<boolean>
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)
