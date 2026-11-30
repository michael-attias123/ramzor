import { useEffect, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { fetchMyClass } from '@/features/class/api'
import { LoginPage } from '@/features/auth/LoginPage'
import { Button } from '@/components/ui/Button'
import { ClassContext } from './ClassContext'

function Centered({ children }: { children: ReactNode }) {
  return <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4 py-10">{children}</main>
}

export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const qc = useQueryClient()

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, current) => {
      setSession(current)
      if (event === 'SIGNED_OUT') qc.clear()
    })
    return () => data.subscription.unsubscribe()
  }, [qc])

  const myClass = useQuery({
    queryKey: ['my-class', session?.user.id],
    queryFn: fetchMyClass,
    enabled: Boolean(session),
  })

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
  if (myClass.isPending) return <Centered><p className="text-center text-ink-2">טוען את הכיתה…</p></Centered>
  if (myClass.error || !myClass.data) {
    return (
      <Centered>
        <h1 className="text-2xl font-semibold">{myClass.error ? 'לא הצלחנו לטעון את הכיתה' : 'עוד לא שויכה אליכם כיתה'}</h1>
        <p className="text-ink-2">
          {myClass.error ? 'בדקו את החיבור לאינטרנט ונסו שוב.' : 'בקשו ממי שיצר את המשתמש לשייך אותו לכיתה, ואז התחברו שוב.'}
        </p>
        <div className="flex gap-3">
          {myClass.error && <Button onClick={() => myClass.refetch()}>לנסות שוב</Button>}
          <Button variant="secondary" onClick={() => supabase.auth.signOut()}>יציאה</Button>
        </div>
      </Centered>
    )
  }
  return <ClassContext.Provider value={myClass.data}>{children}</ClassContext.Provider>
}
