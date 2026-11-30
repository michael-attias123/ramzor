import { useState, type FormEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { supabase, isDemo } from '@/lib/supabase'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { ErrorNote } from '@/components/ui/Section'
import { TrafficMark } from '@/app/Layout'

/**
 * The login email behind a username (scripts/add-teacher.mjs has the same rule;
 * keep them in step). A name in English letters signs in as
 * <name>@ramzor.local. Supabase refuses other letters in an email, so a name
 * such as "יהלי" becomes u.<its UTF-8 bytes in hex>@ramzor.local. The teacher
 * only ever types the name.
 */
export function toLoginEmail(username: string): string {
  const u = username.trim().normalize('NFC').toLowerCase()
  if (u.includes('@')) return u
  if (/^[a-z0-9._-]+$/.test(u)) return `${u}@ramzor.local`
  const hex = [...new TextEncoder().encode(u)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `u.${hex}@ramzor.local`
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
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
        <div className="rounded-xl border border-line bg-surface px-5 py-8 shadow-[0_1px_3px_rgb(16_24_40/0.08)] sm:px-8">
        <div className="mb-7 flex flex-col items-center gap-2 text-center">
          <TrafficMark size={40} />
          <h1 className="text-2xl font-semibold">כניסה לרמזור</h1>
          <p className="text-ink-2">מי צריך תשומת לב השבוע</p>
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
        </div>
        <p className="mt-5 text-center text-ink-2">
          {isDemo ? 'בגרסת ההדגמה אפשר להיכנס עם כל שם משתמש וסיסמה.' : 'שכחתם את הסיסמה? פנו למי שיצר לכם את המשתמש.'}
        </p>
      </main>
    </div>
  )
}
