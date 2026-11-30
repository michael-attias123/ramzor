import { createContext, useContext } from 'react'
import type { ClassRow } from '@/features/class/api'

export const ClassContext = createContext<ClassRow | null>(null)

/** The class on screen. Only used under AuthGate, which provides it. */
export function useClass(): ClassRow {
  const value = useContext(ClassContext)
  if (!value) throw new Error('useClass outside AuthGate')
  return value
}

export interface Account {
  /** The signed-in user. */
  userId: string
  /** Every class this user can use; a manager decides which. */
  classes: ClassRow[]
  /** Switch the class on screen. */
  selectClass: (id: string) => void
  /** A manager: sees the "משתמשים" screen. */
  isAdmin: boolean
}

export const AccountContext = createContext<Account>({ userId: '', classes: [], selectClass: () => {}, isAdmin: false })

export const useAccount = () => useContext(AccountContext)
