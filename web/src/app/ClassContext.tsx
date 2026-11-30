import { createContext, useContext } from 'react'
import type { ClassRow } from '@/features/class/api'

export const ClassContext = createContext<ClassRow | null>(null)

/** The signed-in teacher's class. Only used under AuthGate, which provides it. */
export function useClass(): ClassRow {
  const value = useContext(ClassContext)
  if (!value) throw new Error('useClass outside AuthGate')
  return value
}
