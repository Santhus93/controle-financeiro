import { useContext } from 'react'
import { UiContext, type UiContextValue } from './uiContextValue'

export function useUi(): UiContextValue {
  const context = useContext(UiContext)

  if (!context) throw new Error('useUi deve ser utilizado dentro de UiProvider.')

  return context
}
