import { useState, type FormEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { supabase, isDemo } from '@/lib/supabase'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { ErrorNote } from '@/components/ui/Section'
import { TrafficMark } from '@/app/Layout'

/** A username with no "@" signs in as <username>@ramzor.local (see scripts/add-teacher.mjs). */
export function toLoginEmail(username: string): string {
  const u = username.trim().toLowerCase()
  return u.includes('@') ? u : `${u}@ramzor.local`
}

export function LoginPage() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!username.trim() || !password) {
      setError('צריך למלא שם משתמש וסיסמה')
      return
    }
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email: toLoginEmail(username), password })
    setBusy(false)
    if (error) setError(/fetch|network/i.test(error.message) ? 'אין חיבור לשרת. בדקו את האינטרנט ונסו שוב' : 'שם המשתמש או הסיסמה לא נכונים')
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="h-2 bg-shell" />
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-10">
        <div className="mb-8 flex items-center gap-3">
          <TrafficMark size={44} />
          <div>
            <h1 className="text-3xl font-semibold">רמזור</h1>
            <p className="text-ink-2">מי צריך תשומת לב השבוע</p>
          </div>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
          <Field
            label="שם משתמש"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            dir="auto"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <Field
            label="סיסמה"
            type={show ? 'text' : 'password'}
            autoComplete="current-password"
            dir="auto"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            end={
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                aria-label={show ? 'הסתרת הסיסמה' : 'הצגת הסיסמה'}
                aria-pressed={show}
                className="flex size-11 items-center justify-center rounded-lg text-ink-2 hover:bg-sunk"
              >
                {show ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
              </button>
            }
          />
          {error && <ErrorNote>{error}</ErrorNote>}
          <Button type="submit" size="lg" disabled={busy}>
            {busy ? 'נכנסים…' : 'כניסה'}
          </Button>
        </form>
        <p className="mt-6 text-ink-2">
          {isDemo ? 'בגרסת ההדגמה אפשר להיכנס עם כל שם משתמש וסיסמה.' : 'שכחתם את הסיסמה? פנו למי שיצר לכם את המשתמש.'}
        </p>
      </main>
    </div>
  )
}
