import { useState } from 'react'
import type { Color } from '@/import/types'
import { countMarks, emptyCounts, statusOf } from '@/lib/status'
import { STATUS_WORD, StatusBadge } from '@/components/ui/StatusBadge'
import { ErrorNote } from '@/components/ui/Section'
import { colorIn, slotKey, useDayColors, useDayRule, usePendingMarks, useSetDayColor, useSetMark } from '@/features/class/hooks'
import { DayColorBadge } from '@/features/marks/DayColorBadge'
import { MarkButtons } from '@/features/marks/MarkButtons'
import type { AbsentRow, MarkDetailsRow } from '@/features/class/api'
import { lessonDetails } from '@/lib/details'

interface Mark extends MarkDetailsRow {
  color: Color
  day: string | null
  lesson: number
}

const SAVE_FAILED = 'השינוי לא נשמר. בדקו את החיבור ונסו שוב.'

/**
 * One student's day: its color (automatic from the day's marks, or the
 * teacher's own), then lesson by lesson, each with its mark. Choosing a color
 * sets it; choosing it again clears it. Saved at once. A lesson the class had
 * with no mark for the student says "חיסור".
 */
export function DayLessons({ weekId, studentId, studentName, day, marks, canMark, readOnly = false, absent = [], absentRows = [] }: {
  weekId: string
  studentId: string
  studentName: string
  day: string
  marks: Mark[]
  /** False for a day still ahead. */
  canMark: boolean
  /** A school role on a class they don't teach: the day is shown, nothing can be changed. */
  readOnly?: boolean
  /** Lessons the class had that day with no mark for this student, or an explicit absence (lib/absence.ts). */
  absent?: number[]
  /** This student's explicit absences that day (the event-detail export), with their details. */
  absentRows?: AbsentRow[]
}) {
  const pending = usePendingMarks()
  const setMark = useSetMark()
  const setDayColor = useSetDayColor()
  const rule = useDayRule()
  const { manual } = useDayColors(weekId)
  const [error, setError] = useState<string | null>(null)
  const today = marks.filter((m) => m.day === day)
  const lessons = Array.from({ length: Math.max(8, ...today.map((m) => m.lesson), ...absent) + 1 }, (_, i) => i)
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
  // Missed the whole day: no automatic color (lib/dayColor.ts).
  const auto = shown.length === 0 && absent.length > 0 ? null : statusOf(countMarks(shown).get(studentId) ?? emptyCounts(), rule)
  const own = manual.get(`${studentId}|${day}`) ?? null

  // Marking a missed lesson ends the absence; the tag goes as soon as it is tapped.
  // An explicit absence stays (a late student has a color too).
  const explicit = new Set(absentRows.filter((a) => a.day === day).map((a) => a.lesson))
  const missed = (lesson: number) => explicit.has(lesson) || (absent.includes(lesson) && valueOf(lesson) === null)
  const detailsOf = (lesson: number) =>
    lessonDetails([...today.filter((m) => m.lesson === lesson), ...absentRows.filter((a) => a.day === day && a.lesson === lesson)])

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
            {own || auto ? (
              <DayColorBadge value={{ color: (own ?? auto)!, manual: !!own }} />
            ) : (
              <span className="font-medium text-ink-2">חיסור כל היום</span>
            )}
          </div>
          {readOnly ? (
            <p className="text-[0.95rem] text-ink-2">
              {own ? 'נקבע ידנית על ידי המורים של הכיתה.' : auto ? 'נקבע אוטומטית לפי הסימונים והכללים של הכיתה.' : 'אין סימונים ביום הזה, ולכן אין צבע יום.'}
            </p>
          ) : (
            <>
            <p className="text-[0.95rem] text-ink-2">
              {own
                ? `נקבע ידנית. ${auto ? `לפי הסימונים הוא היה ${STATUS_WORD[auto]}.` : 'בלי בחירה ידנית אין צבע, כי זה יום של חיסור.'} בחירה נוספת באותו צבע מחזירה לחישוב האוטומטי.`
                : auto
                  ? 'נקבע אוטומטית לפי הסימונים והכללים בניהול כיתה. אפשר לבחור צבע אחר:'
                  : 'אין סימונים ביום הזה, ולכן אין צבע יום. אפשר לבחור צבע בכל זאת:'}
            </p>
            <MarkButtons value={own} onChange={saveDay} label={`צבע היום של ${studentName}`} className="sm:max-w-80" />
            </>
          )}
        </div>
      )}
      <ul className="flex flex-col">
        {lessons.map((l) => (
          <li key={l} className="flex flex-col gap-1 border-b border-line py-2 last:border-b-0">
            <div className="flex items-center gap-3">
              <span className="flex w-16 shrink-0 flex-col font-medium">
                <span>
                  שיעור <span className="num">{l}</span>
                </span>
                {missed(l) && <span className="text-[0.85rem] font-normal text-ink-2">חיסור</span>}
              </span>
              {canMark && readOnly ? (
                valueOf(l) ? <StatusBadge status={valueOf(l)!} /> : <span className="text-ink-3">אין סימון</span>
              ) : canMark ? (
                <MarkButtons
                  value={valueOf(l)}
                  onChange={(c) => save(l, c)}
                  label={`${studentName}, שיעור ${l}${missed(l) ? ', חיסור' : ''}`}
                  className="flex-1 sm:max-w-80"
                />
              ) : (
                <span className="text-ink-3">–</span>
              )}
            </div>
            {detailsOf(l) && <p className="ps-[4.75rem] text-[0.95rem] text-ink-2">{detailsOf(l)}</p>}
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
