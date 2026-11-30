import { Trash2 } from 'lucide-react'
import { weekRange } from '@/lib/format'
import { ConfirmButton } from '@/components/ui/ConfirmButton'
import { ErrorNote, Section } from '@/components/ui/Section'
import { useToast } from '@/components/ui/Toast'
import { useDeleteWeek, useWeeks } from '@/features/class/hooks'

const importedAt = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })

export function WeeksList() {
  const weeks = useWeeks()
  const del = useDeleteWeek()
  const toast = useToast()
  return (
    <Section title="שבועות שהועלו">
      {weeks.isPending ? (
        <p className="text-ink-2">טוען…</p>
      ) : !weeks.data?.length ? (
        <p className="text-ink-2">עוד לא הועלה אף שבוע.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {weeks.data.map((w) => (
            <li key={w.id} className="flex min-h-14 items-center justify-between gap-3 py-2">
              <div>
                <p className="font-medium">
                  שבוע <span className="num">{weekRange(w.starts_on, w.ends_on)}</span>
                </p>
                <p className="text-[0.95rem] text-ink-2">
                  הועלה <span className="num">{importedAt.format(new Date(w.imported_at))}</span>
                </p>
              </div>
              <ConfirmButton
                variant="ghost"
                confirmLabel="למחוק?"
                aria-label={`מחיקת שבוע ${weekRange(w.starts_on, w.ends_on)}`}
                disabled={del.isPending}
                onConfirm={() => del.mutate(w.id, { onSuccess: () => toast(`שבוע ${weekRange(w.starts_on, w.ends_on)} נמחק`) })}
              >
                <Trash2 size={18} aria-hidden />
                מחיקה
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
      {del.error && <div className="mt-3"><ErrorNote>המחיקה לא הצליחה. נסו שוב.</ErrorNote></div>}
    </Section>
  )
}
