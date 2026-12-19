import { Link, useLocation, useParams } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { countMarks, emptyCounts, statusOf } from '@/lib/status'
import { weekSummary } from '@/lib/summary'
import { weekRange } from '@/lib/format'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { ErrorNote, Section } from '@/components/ui/Section'
import { useClassWeek, useDayColors, useDayRule, useSelectedWeek, useStudentAbsences, useStudentHistory, useStudents, useThresholds, useView } from '@/features/class/hooks'
import { dayColorsOf } from '@/lib/dayColor'
import { todayISO } from '@/lib/dates'
import { dayName, missesPhrase } from '@/lib/format'
import { DayTabs } from '@/features/marks/DayTabs'
import { ViewToggle } from '@/features/marks/ViewToggle'
import { DayLessons } from './DayLessons'
import { StudentStats } from './StudentStats'
import { ShareDayButton } from '@/features/share/ShareDayButton'
import { ShareWeekButton, WeekPdfButton } from '@/features/share/ShareWeekButton'
import { studentWeekCard } from '@/lib/weekReport'
import { dayCard } from '@/lib/dayCard'
import { useClass } from '@/app/ClassContext'
import type { MarkRow } from '@/features/class/api'
import { WeekGrid } from './WeekGrid'
import { WeekStrip } from './WeekStrip'

export function StudentPage() {
  const { studentId = '' } = useParams()
  const cls = useClass()
  const { list, week, previous, select, weeks } = useSelectedWeek()
  const students = useStudents()
  const history = useStudentHistory(studentId)
  const thresholds = useThresholds()
  const { search } = useLocation()
  const ownMarks = history.data?.marks.filter((m) => m.week_id === week?.id) ?? []
  const { view, setView, day, setDay } = useView(week?.starts_on, ownMarks.map((m) => m.day))
  // With last week, for the change shown in the shared week.
  const { rows, weekMarks, weekAbsent, missed } = useClassWeek(week?.id, previous?.id)
  const absenceHistory = useStudentAbsences(studentId)
  const dayRule = useDayRule()
  const { manual } = useDayColors(week?.id)

  const back = (
    <Link to={`/${search}`} className="inline-flex min-h-11 items-center gap-1 font-medium text-action hover:underline">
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
  // The class's marks decide which days were school days; this student's own marks and choices decide the color.
  const colorOf = dayColorsOf(weekMarks.length ? weekMarks : thisWeek.map((m) => ({ ...m, student_id: student.id })), dayRule, manual)
  // Every mark of the student, dated; a mark from a file without dates counts on its week's Sunday.
  const weekStart = new Map(list.map((w) => [w.id, w.starts_on]))
  const statMarks = marks.flatMap((m) => {
    const date = m.day ?? weekStart.get(m.week_id)
    return date ? [{ color: m.color, date }] : []
  })
  const missedStats = (absenceHistory.data ?? []).map((a) => ({ date: a.day, lessons: a.lessons }))
  // Absences need the class list: someone not in the class that week missed nothing.
  const absentOn = (d: string) => (inWeek ? missed.on(student.id, d) : [])
  // The student's week as it is shared or downloaded (lib/weekReport.ts).
  const weekRow = inWeek ? rows.find((r) => r.id === student.id) : undefined
  const weekCardNow = weekRow
    ? studentWeekCard({ className: cls.name, startsOn: week.starts_on, student: weekRow, marks: weekMarks, absent: weekAbsent, missed, colorOf })
    : null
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
        <p className="text-lg">
          {inWeek ? weekSummary(thisWeek) : 'התלמיד לא הופיע ברשימת הכיתה בשבוע הזה.'}
          {inWeek && missed.total(student.id) > 0 && <> {missesPhrase(missed.total(student.id))} השבוע.</>}
        </p>
      </header>

      <ViewToggle value={view} onChange={setView} />

      {view === 'day' ? (
        <Section
          title={`הסימונים ביום ${dayName(day)}`}
          description={cls.canEdit ? 'בחירה בצבע מסמנת את השיעור, ובחירה נוספת מוחקת. נשמר מיד.' : 'צפייה בלבד: את הסימונים משנים המורים של הכיתה.'}
        >
          <div className="flex flex-col gap-4">
            <DayTabs startsOn={week.starts_on} value={day} onChange={setDay} marked={new Set(thisWeek.flatMap((m) => (m.day ? [m.day] : [])))} />
            {inWeek && day <= todayISO() && (
              <ShareDayButton
                className="self-start"
                card={dayCard({
                  className: cls.name,
                  name: student.full_name,
                  day,
                  marks: thisWeek.filter((m) => m.day === day),
                  absentRows: weekAbsent.filter((a) => a.student_id === student.id && a.day === day),
                  absent: absentOn(day),
                  held: missed.held(day),
                  dayColor: colorOf(student.id, day),
                })}
              />
            )}
            <DayLessons weekId={week.id} studentId={student.id} studentName={student.full_name} day={day} marks={thisWeek} canMark={day <= todayISO()} readOnly={!cls.canEdit} absent={absentOn(day)} absentRows={weekAbsent.filter((a) => a.student_id === student.id)} />
          </div>
        </Section>
      ) : (
        inWeek && (
          <Section title="הסימונים של השבוע" description="לפי יום ושיעור. בעמודת הסיכום הצבע של כל יום. אפשר לבחור אילו צבעים להציג.">
            {weekCardNow && (
              <div className="mb-4 flex flex-wrap gap-2">
                <ShareWeekButton card={weekCardNow} />
                <WeekPdfButton card={weekCardNow} />
              </div>
            )}
            <WeekGrid startsOn={week.starts_on} marks={thisWeek} dayColorOf={(d) => colorOf(student.id, d)} absentOn={absentOn} />
          </Section>
        )
      )}

      <Section title="סטטיסטיקה" description="איזה חלק מהשיעורים שסומנו היה בכל צבע. שיעור שהתקיים בלי סימון לתלמיד הוא חיסור, ונספר בנפרד.">
        <StudentStats marks={statMarks} missed={missedStats} />
      </Section>

      {strip.length > 1 && (
        <Section title="השבועות האחרונים" description="בחירה בשבוע מציגה אותו">
          <WeekStrip weeks={strip} current={week.starts_on} onSelect={select} />
        </Section>
      )}
    </div>
  )
}
