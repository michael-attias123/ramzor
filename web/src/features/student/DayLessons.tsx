import { useState } from 'react'
import type { Color } from '@/import/types'
import { ErrorNote } from '@/components/ui/Section'
import { colorIn, slotKey, usePendingMarks, useSetMark } from '@/features/class/hooks'
import { MarkButtons } from '@/features/marks/MarkButtons'

interface Mark {
  color: Color
  day: string | null
  lesson: number
}

/**
 * One student's day, lesson by lesson, each with its mark. Choosing a color
 * marks the lesson; choosing it again clears it. Saved at once.
 */
export function DayLessons({ studentId, studentName, day, marks, canMark }: {
  studentId: string
  studentName: string
  day: string
  marks: Mark[]
  /** False for a day still ahead. */
  canMark: boolean
}) {
  const pending = usePendingMarks()
  const setMark = useSetMark()
  const [error, setError] = useState<string | null>(null)
  const today = marks.filter((m) => m.day === day)
  const lessons = Array.from({ length: Math.max(7, ...today.map((m) => m.lesson)) + 1 }, (_, i) => i)
  const undated = marks.filter((m) => m.day === null).length

  const valueOf = (lesson: number) => {
    const key = slotKey(studentId, day, lesson)
    return pending.has(key) ? pending.get(key)! : colorIn(today.filter((m) => m.lesson === lesson))
  }
  const save = (lesson: number, color: Color | null) => {
    setError(null)
    setMark.mutate({ studentId, day, lesson, color }, { onError: () => setError('הסימון לא נשמר. בדקו את החיבור ונסו שוב.') })
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <ErrorNote>{error}</ErrorNote>}
      {!canMark && <p className="text-ink-2">היום הזה עוד לא הגיע, אז אין בו סימונים.</p>}
      <ul className="flex flex-col">
        {lessons.map((l) => (
          <li key={l} className="flex items-center gap-3 border-b border-line py-2 last:border-b-0">
            <span className="w-16 shrink-0 font-medium">
              שיעור <span className="num">{l}</span>
            </span>
            {canMark ? (
              <MarkButtons value={valueOf(l)} onChange={(c) => save(l, c)} label={`${studentName}, שיעור ${l}`} className="flex-1 sm:max-w-80" />
            ) : (
              <span className="text-ink-3">–</span>
            )}
          </li>
        ))}
      </ul>
      {undated > 0 && (
        <p className="text-[0.95rem] text-ink-2">
          יש השבוע גם <span className="num">{undated}</span> סימונים בלי יום, מקובץ שלא היו בו תאריכים. הם מופיעים בתצוגה השבועית.
        </p>
      )}
    </div>
  )
}
