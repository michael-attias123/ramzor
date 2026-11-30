import { useState, type FormEvent } from 'react'
import { RotateCcw } from 'lucide-react'
import { demoTools } from '@/lib/supabase'
import { Button } from '@/components/ui/Button'
import { ConfirmButton } from '@/components/ui/ConfirmButton'
import { Field } from '@/components/ui/Field'
import { Section } from '@/components/ui/Section'

/**
 * Demo only: start an empty class of any name (to try the first upload, even
 * with a teacher's own files) or go back to the invented sample class.
 */
export function DemoClassCard() {
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  if (!demoTools) return null
  const sample = demoTools.isSampleData()

  // Enter does not replace the data: only the two-tap button below does.
  const submit = (e: FormEvent) => e.preventDefault()

  return (
    <Section
      title="כיתה חדשה בהדגמה"
      description="אפשר להתחיל כיתה ריקה ולהעלות אליה את קובצי השבוע, גם קבצים אמיתיים. הנתונים נשמרים רק בדפדפן הזה ולא נשלחים לשום מקום."
    >
      <form onSubmit={submit} className="flex max-w-sm flex-col gap-4" noValidate>
        <Field
          label="שם הכיתה"
          hint="בדיוק כמו בקבצים, למשל יא2"
          value={name}
          error={error}
          onChange={(e) => {
            setName(e.target.value)
            setError(null)
          }}
        />
        <div className="flex flex-wrap gap-3">
          {/* Starting over replaces what is in the demo now, so it takes a second tap. */}
          <ConfirmButton
            variant="secondary"
            confirmLabel="להחליף את הנתונים?"
            onConfirm={() => (name.trim() ? demoTools!.startEmptyClass(name) : setError('כתבו את שם הכיתה, למשל יא2'))}
          >
            יצירת כיתה ריקה
          </ConfirmButton>
          {!sample && (
            <Button variant="ghost" onClick={() => demoTools!.resetDemo()}>
              <RotateCcw size={18} aria-hidden />
              חזרה לנתוני ההדגמה
            </Button>
          )}
        </div>
      </form>
    </Section>
  )
}
