import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays, todayISO, weekStart } from '@/lib/dates'
import { dayName, weekRange } from '@/lib/format'
import type { Color } from '@/import/types'
import { cn } from '@/lib/cn'
import { ErrorNote } from '@/components/ui/Section'
import { colorIn, slotKey, usePendingMarks, useSetMark, useStudents, useWeekData, useWeeks } from '@/features/class/hooks'
import { DayTabs } from './DayTabs'
import { MarkButtons } from './MarkButtons'

const collator = new Intl.Collator('he')
const LESSONS = [0, 1, 2, 3, 4, 5, 6, 7, 8]
const isDay = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s)

/**
 * Marking a lesson from the app: pick the day and the lesson, then a color for
 * each student, like taking attendance. Each tap is saved at once.
 */
export function MarkPage() {
  const weeks = useWeeks()
  const students = useStudents()
  const [params, setParams] = useSearchParams()
  const today = todayISO()
  const wantedDay = params.get('day')
  const day = isDay(wantedDay) && wantedDay <= today ? wantedDay : today
  const wantedLesson = Number(params.get('lesson') ?? 1)
  const lesson = Number.isInteger(wantedLesson) && wantedLesson >= 0 && wantedLesson <= 12 ? wantedLesson : 1
  const startsOn = weekStart(day)

  const list = weeks.data ?? []
  const week = list.find((w) => w.starts_on === startsOn)
  // The class list: this week's, or (for a week not uploaded yet) the latest earlier one's, or the nearest later one's.
  const rosterWeek = week ?? list.find((w) => w.starts_on < startsOn) ?? list[list.length - 1]
  const { marks, roster } = useWeekData(week?.id, rosterWeek?.id)
  const pending = usePendingMarks()
  const setMark = useSetMark()
  const [error, setError] = useState<string | null>(null)

  const go = (changes: { day?: string; lesson?: number }) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        if (changes.day) next.set('day', changes.day)
        if (changes.lesson !== undefined) next.set('lesson', String(changes.lesson))
        return next
      },
      { replace: true },
    )

  if (weeks.isPending || students.isPending || (rosterWeek && roster.isPending)) return <p className="text-ink-2">טוען…</p>
  if (weeks.error || students.error || roster.error || marks.error) {
    return <ErrorNote>לא הצלחנו לטעון את הכיתה. בדקו את החיבור ונסו לרענן.</ErrorNote>
  }
  if (!rosterWeek) return <NoRoster />

  const names = new Map((students.data ?? []).map((s) => [s.id, s.full_name]))
  const people = (roster.data ?? [])
    .map((r) => ({ id: r.student_id, name: names.get(r.student_id) ?? '' }))
    .sort((a, b) => collator.compare(a.name, b.name))
  const weekMarks = week ? (marks.data ?? []) : []
  const dayMarks = weekMarks.filter((m) => m.day === day)
  const valueOf = (studentId: string) => {
    const key = slotKey(studentId, day, lesson)
    return pending.has(key) ? pending.get(key)! : colorIn(dayMarks.filter((m) => m.student_id === studentId && m.lesson === lesson))
  }
  const markedCount = people.filter((p) => valueOf(p.id) !== null).length
  const lessons = [...new Set([...LESSONS, ...dayMarks.map((m) => m.lesson)])].sort((a, b) => a - b)
  const lessonsWithMarks = new Set(dayMarks.map((m) => m.lesson))

  const save = (studentId: string, color: Color | null) => {
    setError(null)
    setMark.mutate(
      { studentId, day, lesson, color },
      { onError: () => setError('הסימון לא נשמר. בדקו את החיבור ונסו שוב.') },
    )
  }

  const arrow =
    'flex size-11 items-center justify-center rounded-full border border-line bg-surface text-ink hover:bg-sunk disabled:opacity-35 disabled:hover:bg-surface'
  const nextWeekDay = addDays(day, 7) > today ? today : addDays(day, 7)

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold sm:text-[1.75rem]">סימון שיעור</h1>
          <p className="mt-0.5 text-ink-2">
            שבוע <span className="num">{weekRange(startsOn, addDays(startsOn, 6))}</span>
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" className={arrow} onClick={() => go({ day: addDays(day, -7) })} aria-label="השבוע הקודם">
            <ChevronRight size={22} aria-hidden />
          </button>
          <button
            type="button"
            className={arrow}
            disabled={addDays(startsOn, 7) > today}
            onClick={() => go({ day: nextWeekDay })}
            aria-label="השבוע הבא"
          >
            <ChevronLeft size={22} aria-hidden />
          </button>
        </div>
      </div>

      <DayTabs
        startsOn={startsOn}
        value={day}
        onChange={(d) => go({ day: d })}
        marked={new Set(weekMarks.flatMap((m) => (m.day ? [m.day] : [])))}
        lastDay={today}
      />

      <div className="flex flex-col gap-2">
        <p id="lesson-label" className="font-medium">שיעור</p>
        <div role="group" aria-labelledby="lesson-label" className="grid grid-cols-5 gap-1.5 sm:grid-cols-9">
          {lessons.map((l) => {
            const on = l === lesson
            return (
              <button
                key={l}
                type="button"
                aria-pressed={on}
                onClick={() => go({ lesson: l })}
                className={cn(
                  'relative min-h-11 rounded-lg border font-medium transition-colors',
                  on ? 'border-action bg-action/10 text-action-hover ring-1 ring-action' : 'border-line bg-surface hover:bg-sunk',
                )}
              >
                <span className="num">{l}</span>
                {lessonsWithMarks.has(l) && (
                  <>
                    <span aria-hidden className={cn('absolute top-1.5 end-1.5 size-1.5 rounded-full', on ? 'bg-action' : 'bg-ink-3')} />
                    <span className="sr-only">, יש סימונים</span>
                  </>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}

      <section aria-labelledby="mark-list-title" className="overflow-hidden rounded-xl border border-line bg-surface shadow-[0_1px_2px_rgb(16_24_40/0.05)]">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-line bg-sunk px-4 py-3">
          <h2 id="mark-list-title" className="text-lg font-semibold">
            יום {dayName(day)}, שיעור <span className="num">{lesson}</span>
          </h2>
          <p className="text-[0.95rem] text-ink-2" aria-live="polite">
            סומנו <span className="num">{markedCount}</span> מתוך <span className="num">{people.length}</span>
          </p>
        </div>
        <ul>
          {people.map((p) => (
            <li key={p.id} className="flex flex-col gap-2 border-b border-line px-4 py-3 last:border-b-0 sm:flex-row sm:items-center sm:gap-4">
              <span className="min-w-0 flex-1 truncate text-lg font-medium" title={p.name}>{p.name}</span>
              <MarkButtons
                value={valueOf(p.id)}
                onChange={(c) => save(p.id, c)}
                label={`${p.name}, שיעור ${lesson}`}
                className="sm:w-80 sm:shrink-0"
              />
            </li>
          ))}
        </ul>
      </section>
      <p className="text-[0.95rem] text-ink-2">
        כל בחירה נשמרת מיד. בחירה נוספת באותו צבע מוחקת את הסימון. סימון מהאפליקציה נשאר גם אחרי העלאת קובץ.
      </p>
    </div>
  )
}

function NoRoster() {
  return (
    <div className="mx-auto mt-6 flex max-w-md flex-col items-center gap-4 rounded-xl border border-line bg-surface px-6 py-10 text-center shadow-[0_1px_2px_rgb(16_24_40/0.05)]">
      <h1 className="text-2xl font-semibold">עוד אין רשימת תלמידים</h1>
      <p className="text-ink-2">רשימת הכיתה נוצרת בהעלאה הראשונה של קובצי האקסל. אחרי שתעלו שבוע אחד, אפשר לסמן כאן כל שיעור.</p>
      <Link to="/manage#upload" className="inline-flex min-h-12 items-center rounded-lg bg-action px-6 text-lg font-medium text-action-ink hover:bg-action-hover">
        להעלאת הקבצים
      </Link>
    </div>
  )
}
