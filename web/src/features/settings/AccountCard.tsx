import { useState, type FormEvent } from 'react'
import { LogOut } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { ErrorNote, Section } from '@/components/ui/Section'
import { useToast } from '@/components/ui/Toast'

export function AccountCard() {
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (password.length < 8) return setError('הסיסמה צריכה להיות באורך 8 תווים לפחות')
    if (password !== again) return setError('הסיסמאות לא זהות')
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) return setError('לא הצלחנו לשנות את הסיסמה. נסו שוב.')
    setError(null)
    setPassword('')
    setAgain('')
    toast('הסיסמה שונתה')
  }

  return (
    <Section title="החשבון שלי">
      <form onSubmit={submit} className="flex max-w-sm flex-col gap-4" noValidate>
        <Field label="סיסמה חדשה" type="password" autoComplete="new-password" hint="לפחות 8 תווים" value={password} onChange={(e) => setPassword(e.target.value)} />
        <Field label="שוב, לאימות" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" variant="secondary" disabled={busy}>{busy ? 'שומרים…' : 'שינוי סיסמה'}</Button>
          <Button variant="secondary" onClick={() => supabase.auth.signOut()}>
            <LogOut size={18} aria-hidden />
            יציאה מהחשבון
          </Button>
        </div>
      </form>
    </Section>
  )
}
