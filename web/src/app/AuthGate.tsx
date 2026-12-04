import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { fetchAccess, fetchMyClasses } from '@/features/class/api'
import { LoginPage } from '@/features/auth/LoginPage'
import { Button } from '@/components/ui/Button'
import { AccountContext, ClassContext, type Account } from './ClassContext'

function Centered({ children }: { children: ReactNode }) {
  return <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4 py-10">{children}</main>
}

// The class last opened on this device, for someone with more than one. Only
// an id; no student data is kept in the browser.
const CLASS_KEY = 'ramzor-class'
function readClassId(): string | null {
  try {
    return localStorage.getItem(CLASS_KEY)
  } catch {
    return null
  }
}
function writeClassId(id: string) {
  try {
    localStorage.setItem(CLASS_KEY, id)
  } catch {
    // Not remembered; the first class opens next time.
  }
}

export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [classId, setClassId] = useState<string | null>(readClassId)
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, current) => {
      setSession(current)
      if (event === 'SIGNED_OUT') qc.clear()
    })
    return () => data.subscription.unsubscribe()
  }, [qc])

  const userId = session?.user.id
  const classes = useQuery({ queryKey: ['my-classes', userId], queryFn: fetchMyClasses, enabled: Boolean(session) })
  const access = useQuery({ queryKey: ['my-access', userId], queryFn: fetchAccess, enabled: Boolean(session) })
  const isAdmin = { ...access, data: access.data?.is_admin }

  const selectClass = useCallback(
    (id: string) => {
      setClassId(id)
      writeClassId(id)
      // A student or a week of the old class means nothing in the new one.
      navigate(pathname.startsWith('/student') ? '/' : pathname)
    },
    [navigate, pathname],
  )
  const list = classes.data
  const account = useMemo<Account>(
    () => ({ userId: userId ?? '', classes: list ?? [], selectClass, isAdmin: Boolean(access.data?.is_admin), role: access.data?.role ?? null }),
    [userId, list, selectClass, access.data],
  )

  if (!isSupabaseConfigured) {
    return (
      <Centered>
        <h1 className="text-2xl font-semibold">רמזור עוד לא מחובר למסד נתונים</h1>
        <p className="text-ink-2">
          הריצו <code className="num rounded bg-sunk px-1.5">./scripts/local.sh</code> מתיקיית הפרויקט. ההוראות המלאות נמצאות בקובץ README.md.
        </p>
      </Centered>
    )
  }
  if (session === undefined) return <Centered><p className="text-center text-ink-2">טוען…</p></Centered>
  if (!session) return <LoginPage />
  if (classes.isPending || isAdmin.isPending) return <Centered><p className="text-center text-ink-2">טוען את הכיתה…</p></Centered>
  const failed = classes.error || isAdmin.error
  if (failed || (!list?.length && !isAdmin.data)) {
    return (
      <Centered>
        <h1 className="text-2xl font-semibold">{failed ? 'לא הצלחנו לטעון את הכיתה' : 'עוד לא שויכה אליכם כיתה'}</h1>
        <p className="text-ink-2">
          {failed ? 'בדקו את החיבור לאינטרנט ונסו שוב.' : 'בקשו ממי שיצר את המשתמש לשייך אותו לכיתה, ואז התחברו שוב.'}
        </p>
        <div className="flex gap-3">
          {failed && <Button onClick={() => { classes.refetch(); access.refetch() }}>לנסות שוב</Button>}
          <Button variant="secondary" onClick={() => supabase.auth.signOut()}>יציאה</Button>
        </div>
      </Centered>
    )
  }

  // A manager with no class of their own still gets the users screen.
  const found = list?.find((c) => c.id === classId) ?? list?.[0] ?? null
  // A school role reads every class; only a class they teach can be changed.
  const current = found ? { ...found, canEdit: Boolean(access.data?.teaches.includes(found.id)) } : null
  return (
    <AccountContext.Provider value={account}>
      <ClassContext.Provider value={current}>{children}</ClassContext.Provider>
    </AccountContext.Provider>
  )
}
