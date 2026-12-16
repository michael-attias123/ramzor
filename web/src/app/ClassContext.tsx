import { createContext, useContext } from 'react'
import type { ClassRow, SchoolRole } from '@/features/class/api'

/** The class on screen, and whether this user may change it (they teach it). */
export interface CurrentClass extends ClassRow {
  /** False for a school role looking at a class they don't teach: read only. */
  canEdit: boolean
}

export const ClassContext = createContext<CurrentClass | null>(null)

/** The class on screen. Only used under AuthGate, which provides it. */
export function useClass(): CurrentClass {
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
  /** A school role (principal, counselor): every class, read only. */
  role: SchoolRole | null
}

export const AccountContext = createContext<Account>({ userId: '', classes: [], selectClass: () => {}, isAdmin: false, role: null })

export const useAccount = () => useContext(AccountContext)
