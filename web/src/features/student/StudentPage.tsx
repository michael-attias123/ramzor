import { Link, useParams } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { countMarks, emptyCounts, statusOf } from '@/lib/status'
import { weekSummary } from '@/lib/summary'
import { weekRange } from '@/lib/format'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { ErrorNote, Section } from '@/components/ui/Section'
import { useSelectedWeek, useStudentHistory, useStudents, useThresholds } from '@/features/class/hooks'
import type { MarkRow } from '@/features/class/api'
import { RedGrid } from './RedGrid'
import { WeekStrip } from './WeekStrip'

function LessonChips({ marks, tone, label }: { marks: MarkRow[]; tone: string; label: string }) {
  const byLesson = new Map<number, number>()
  for (const m of marks) byLesson.set(m.lesson, (byLesson.get(m.lesson) ?? 0) + 1)
  const lessons = [...byLesson.entries()].sort((a, b) => a[0] - b[0])
  return (
    <div>
      <h3 className="mb-2 font-medium">{label}</h3>
      {lessons.length === 0 ? (
        <p className="text-ink-3">אין השבוע</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {lessons.map(([lesson, n]) => (
            <li key={lesson} className={`rounded-full px-3 py-1 ${tone}`}>
              שיעור <span className="num font-semibold">{lesson}</span>
              {n > 1 && <> · <span className="num">{n}</span> פעמים</>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function StudentPage() {
  const { studentId = '' } = useParams()
  const { list, week, select, weeks } = useSelectedWeek()
  const students = useStudents()
  const history = useStudentHistory(studentId)
  const thresholds = useThresholds()

  const back = (
    <Link to={week ? `/?week=${week.starts_on}` : '/'} className="inline-flex min-h-11 items-center gap-1 font-medium text-action hover:underline">
      <ChevronRight size={20} aria-hidden />
      לכל הכיתה
    </Link>
  )
  if (weeks.isPending || students.isPending || history.isPending) return <div>{back}<p className="mt-4 text-ink-2">טוען…</p></div>
  const student = students.data?.find((s) => s.id === studentId)
  if (history.error || students.error) return <div className="flex flex-col gap-4">{back}<ErrorNote>לא הצלחנו לטעון את הנתונים. נסו לרענן.</ErrorNote></div>
  if (!student || !week) return <div className="flex flex-col gap-4">{back}<p className="text-ink-2">התלמיד לא נמצא בכיתה.</p></div>

  const { marks, weekIds } = history.data
  const perWeek = new Map<string, MarkRow[]>()
  for (const m of marks) perWeek.set(m.week_id, [...(perWeek.get(m.week_id) ?? []), m])
  const statusIn = (weekId: string) =>
    weekIds.has(weekId) ? statusOf(countMarks(perWeek.get(weekId) ?? []).get(studentId) ?? emptyCounts(), thresholds) : null

  const inWeek = weekIds.has(week.id)
  const thisWeek = perWeek.get(week.id) ?? []
  const status = statusIn(week.id)
  const strip = list.slice(0, 8).reverse().map((w) => ({ startsOn: w.starts_on, status: statusIn(w.id) }))

  return (
    <div className="flex flex-col gap-5">
      {back}
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="min-w-0 text-2xl font-semibold break-words sm:text-3xl">{student.full_name}</h1>
          {status && <StatusBadge status={status} className="text-lg" />}
        </div>
        <p className="text-ink-2">
          שבוע <span className="num">{weekRange(week.starts_on, week.ends_on)}</span>
        </p>
        <p className="text-lg">{inWeek ? weekSummary(thisWeek) : 'התלמיד לא הופיע ברשימת הכיתה בשבוע הזה.'}</p>
      </header>

      {inWeek && (
        <>
          <Section title="סימונים אדומים">
            <RedGrid startsOn={week.starts_on} marks={thisWeek.filter((m) => m.color === 'red')} />
          </Section>
          <Section title="צהוב וירוק לפי שיעור" description="מספר השיעור כמו בקובץ, לאורך כל השבוע">
            <div className="flex flex-col gap-5">
              <LessonChips label="צהוב" tone="bg-yellow-tint text-yellow-text" marks={thisWeek.filter((m) => m.color === 'yellow')} />
              <LessonChips label="ירוק" tone="bg-green-tint text-green-text" marks={thisWeek.filter((m) => m.color === 'green')} />
            </div>
          </Section>
        </>
      )}

      {strip.length > 1 && (
        <Section title="השבועות האחרונים" description="בחירה בשבוע מציגה אותו">
          <WeekStrip weeks={strip} current={week.starts_on} onSelect={select} />
        </Section>
      )}
    </div>
  )
}
