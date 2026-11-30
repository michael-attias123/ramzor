import { useState } from 'react'
import type { Color } from '@/import/types'
import { countMarks, emptyCounts, statusOf } from '@/lib/status'
import { STATUS_WORD } from '@/components/ui/StatusBadge'
import { ErrorNote } from '@/components/ui/Section'
import { colorIn, slotKey, useDayColors, useDayRule, usePendingMarks, useSetDayColor, useSetMark } from '@/features/class/hooks'
import { DayColorBadge } from '@/features/marks/DayColorBadge'
import { MarkButtons } from '@/features/marks/MarkButtons'

interface Mark {
  color: Color
  day: string | null
  lesson: number
}

const SAVE_FAILED = 'השינוי לא נשמר. בדקו את החיבור ונסו שוב.'

/**
 * One student's day: its color (automatic from the day's marks, or the
 * teacher's own), then lesson by lesson, each with its mark. Choosing a color
 * sets it; choosing it again clears it. Saved at once.
 */
export function DayLessons({ weekId, studentId, studentName, day, marks, canMark }: {
  weekId: string
  studentId: string
  studentName: string
  day: string
  marks: Mark[]
  /** False for a day still ahead. */
  canMark: boolean
}) {
  const pending = usePendingMarks()
  const setMark = useSetMark()
  const setDayColor = useSetDayColor()
  const rule = useDayRule()
  const { manual } = useDayColors(weekId)
  const [error, setError] = useState<string | null>(null)
  const today = marks.filter((m) => m.day === day)
  const lessons = Array.from({ length: Math.max(8, ...today.map((m) => m.lesson)) + 1 }, (_, i) => i)
  const undated = marks.filter((m) => m.day === null).length

  const valueOf = (lesson: number) => {
    const key = slotKey(studentId, day, lesson)
    return pending.has(key) ? pending.get(key)! : colorIn(today.filter((m) => m.lesson === lesson))
  }
  // The automatic color counts the lessons as they show, pending taps included.
  const shown = lessons.flatMap((l) => {
    const c = valueOf(l)
    return c ? [{ student_id: studentId, color: c }] : []
  })
  const auto = statusOf(countMarks(shown).get(studentId) ?? emptyCounts(), rule)
  const own = manual.get(`${studentId}|${day}`) ?? null

  const save = (lesson: number, color: Color | null) => {
    setError(null)
    setMark.mutate({ studentId, day, lesson, color }, { onError: () => setError(SAVE_FAILED) })
  }
  const saveDay = (color: Color | null) => {
    setError(null)
    setDayColor.mutate({ studentId, day, color }, { onError: () => setError(SAVE_FAILED) })
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <ErrorNote>{error}</ErrorNote>}
      {!canMark ? (
        <p className="text-ink-2">היום הזה עוד לא הגיע, אז אין בו סימונים.</p>
      ) : (
        <div className="flex flex-col gap-2.5 rounded-xl bg-sunk p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-lg font-semibold">צבע היום</p>
            <DayColorBadge value={{ color: own ?? auto, manual: !!own }} />
          </div>
          <p className="text-[0.95rem] text-ink-2">
            {own
              ? `נקבע ידנית. לפי הסימונים הוא היה ${STATUS_WORD[auto]}. בחירה נוספת באותו צבע מחזירה לחישוב האוטומטי.`
              : 'נקבע אוטומטית לפי הסימונים והכללים בניהול כיתה. אפשר לבחור צבע אחר:'}
          </p>
          <MarkButtons value={own} onChange={saveDay} label={`צבע היום של ${studentName}`} className="sm:max-w-80" />
        </div>
      )}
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
