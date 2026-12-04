import { useEffect, useId, useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { ErrorNote } from '@/components/ui/Section'
import { useToast } from '@/components/ui/Toast'
import { dayMonth, dayName } from '@/lib/format'
import { isStale } from '@/lib/unwrap'
import type { MarkKind } from '@/import/types'
import { kindsPhrase } from '@/features/settings/UploadReview'
import { useDeleteDay, useUndoBatch } from './hooks'

export interface DayRow {
  student_id: string
  color: MarkKind
  source?: 'file' | 'app'
}

/**
 * "מחיקת היום": a sheet that says exactly what goes (how many marks of how
 * many students, by color, app marks included), a box to tick, and only then
 * the red button. Afterwards a toast offers "ביטול" (undo_batch).
 */
export function DeleteDaySheet({ day, rows, onClose }: { day: string; rows: DayRow[]; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [sure, setSure] = useState(false)
  const del = useDeleteDay()
  const undo = useUndoBatch()
  const toast = useToast()
  const titleId = useId()
  const boxId = useId()

  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])

  const counts: Partial<Record<MarkKind, number>> = {}
  for (const r of rows) counts[r.color] = (counts[r.color] ?? 0) + 1
  const students = new Set(rows.map((r) => r.student_id)).size
  const fromApp = rows.filter((r) => r.source === 'app').length
  const when = `יום ${dayName(day)}, ${dayMonth(day)}`

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      className="m-0 mt-auto w-full max-w-none rounded-t-xl bg-surface p-0 text-ink shadow-[0_-6px_24px_rgb(16_24_40/0.18)] backdrop:bg-black/40 sm:m-auto sm:max-w-md sm:rounded-xl"
    >
      <div className="flex flex-col gap-4 p-4 pb-safe sm:p-6">
        <div className="flex flex-col gap-1.5">
          <h2 id={titleId} className="text-xl font-semibold">
            מחיקת יום {dayName(day)}, <span className="num">{dayMonth(day)}</span>
          </h2>
          <p className="text-ink-2">
            יימחקו <span className="num">{rows.length}</span> סימונים של <span className="num">{students}</span> תלמידים
            {rows.length ? `: ${kindsPhrase(counts)}` : ''}.
            {fromApp > 0 && (
              <>
                {' '}
                כולל <span className="num">{fromApp}</span> שסומנו באפליקציה.
              </>
            )}
          </p>
        </div>
        <label htmlFor={boxId} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-line px-3 py-2">
          <input
            id={boxId}
            type="checkbox"
            checked={sure}
            onChange={(e) => setSure(e.target.checked)}
            className="size-5 shrink-0 accent-[var(--red-lamp)]"
          />
          הבנתי שכל הסימונים של היום יימחקו
        </label>
        {del.error && <ErrorNote>המחיקה לא הצליחה. בדקו את החיבור ונסו שוב.</ErrorNote>}
        <div className="flex flex-col gap-2 sm:flex-row-reverse sm:justify-start">
          <Button
            variant="danger"
            size="lg"
            disabled={!sure || del.isPending}
            onClick={() =>
              del.mutate(day, {
                onSuccess: (res) => {
                  ref.current?.close()
                  const batch = res.batch_id
                  toast(
                    `${when} נמחק`,
                    batch
                      ? {
                          label: 'ביטול',
                          onClick: () =>
                            undo.mutate(batch, {
                              onSuccess: () => toast('היום הוחזר'),
                              onError: (err) => toast(isStale(err) ? 'אי אפשר לבטל, כי היו שינויים מאז.' : 'הביטול לא הצליח. נסו שוב מניהול כיתה.'),
                            }),
                        }
                      : undefined,
                  )
                },
              })
            }
          >
            <Trash2 size={20} aria-hidden />
            {del.isPending ? 'מוחקים…' : 'כן, למחוק את היום'}
          </Button>
          <Button variant="secondary" size="lg" onClick={() => ref.current?.close()} disabled={del.isPending} autoFocus>
            ביטול
          </Button>
        </div>
      </div>
    </dialog>
  )
}
