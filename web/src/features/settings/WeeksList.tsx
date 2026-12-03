import { RotateCcw, Trash2 } from 'lucide-react'
import { dayMonth, dayName, weekRange } from '@/lib/format'
import { toISO } from '@/lib/dates'
import { ConfirmButton } from '@/components/ui/ConfirmButton'
import { ErrorNote, Section } from '@/components/ui/Section'
import { useToast } from '@/components/ui/Toast'
import { useDeleteWeek, useLatestBatch, useUndoBatch, useWeeks } from '@/features/class/hooks'
import { isStale } from '@/lib/unwrap'
import type { BatchRow } from '@/features/class/api'

const time = new Intl.DateTimeFormat('he-IL', { hour: '2-digit', minute: '2-digit' })
/** "28/11, 21:31": the same day/month form as every other date in the app. */
const importedAt = { format: (d: Date) => `${dayMonth(toISO(d))}, ${time.format(d)}` }

/** "העלאה ב־03/12, 21:31" or "מחיקת יום שלישי 01/12" */
function batchLine(b: BatchRow) {
  const day = typeof b.summary.day === 'string' ? b.summary.day : null
  if (b.kind === 'delete_day' && day) {
    return (
      <>
        מחיקת יום {dayName(day)} <span className="num">{dayMonth(day)}</span>
      </>
    )
  }
  return (
    <>
      ההעלאה האחרונה, <span className="num">{importedAt.format(new Date(b.created_at))}</span>
    </>
  )
}

/**
 * The class's latest upload or day delete, which can be undone as long as
 * nothing came after it (undo_batch).
 */
function LastChange() {
  const latest = useLatestBatch()
  const undo = useUndoBatch()
  const toast = useToast()
  const b = latest.data
  if (!b) return null
  const label = b.kind === 'upload' ? 'ביטול ההעלאה האחרונה' : 'ביטול המחיקה'
  return (
    <div className="mb-3 flex min-h-14 flex-wrap items-center justify-between gap-3 rounded-xl bg-sunk px-3 py-2">
      <p className="text-ink-2">{batchLine(b)}</p>
      <ConfirmButton
        variant="secondary"
        confirmLabel="לבטל?"
        disabled={undo.isPending}
        onConfirm={() =>
          undo.mutate(b.id, {
            onSuccess: () => toast(b.kind === 'upload' ? 'ההעלאה בוטלה' : 'היום הוחזר'),
            onError: (err) => toast(isStale(err) ? 'אי אפשר לבטל, כי היו שינויים מאז.' : 'הביטול לא הצליח. נסו שוב.'),
          })
        }
      >
        <RotateCcw size={18} aria-hidden />
        {label}
      </ConfirmButton>
    </div>
  )
}

export function WeeksList() {
  const weeks = useWeeks()
  const del = useDeleteWeek()
  const toast = useToast()
  return (
    <Section title="שבועות שהועלו">
      <LastChange />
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
