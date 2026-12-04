import type { Color } from '@/import/types'
import type { DayColor } from './dayColor'
import { absences, type OtherGroupRow } from './absence'

/** A lesson's cell: its color, 'absent' for a lesson the class had with no mark for the student, or null. */
export type ReportCell = Color | 'absent' | null

export interface DayReportRow {
  name: string
  /** Each of the report's lessons, in order. */
  marks: ReportCell[]
  /** Lessons missed this day. */
  absent: number
  day: DayColor | null
}

export interface DayReport {
  className: string
  day: string
  lessons: number[]
  rows: DayReportRow[]
  /** For each color: how many marks in each lesson, and how many students have it as their day color. */
  totals: { color: Color; perLesson: number[]; marks: number; students: number }[]
  /** Absences in each lesson, in all, and how many students missed at least one lesson. */
  absent: { perLesson: number[]; lessons: number; students: number }
  /** Each lesson's subject, when the event-detail export gave one (the most common that day). */
  subjects: (string | null)[]
  /** The teachers' notes that day, by student and lesson. */
  notes: { name: string; lesson: number; note: string }[]
}

const COLORS: Color[] = ['red', 'yellow', 'green']

interface LessonRow {
  student_id: string
  day: string | null
  lesson: number
  week_id?: string
  subject?: string | null
  note?: string | null
}
const collator = new Intl.Collator('he')

/**
 * The whole class on one day, as a table: a row per student with the mark in
 * each lesson (1 to 8, and 0 when anyone was marked in it) and the day's
 * color, then a total per color and of absences. A lesson the class had with
 * no mark for a student is an absence (lib/absence.ts). The students given are
 * the week's class list.
 */
export function buildDayReport(input: {
  className: string
  day: string
  students: { id: string; name: string }[]
  /** The week's marks, every student. */
  marks: (LessonRow & { color: Color })[]
  /** Lessons of another group (parallel groups): not absences. */
  otherGroups?: OtherGroupRow[]
  /** Explicit absences (the event-detail export). */
  absent?: LessonRow[]
  colorOf: (studentId: string, day: string) => DayColor | null
}): DayReport {
  const today = input.marks.filter((m) => m.day === input.day)
  const missed = absences(input.marks, input.otherGroups, input.absent)
  const todayAll: LessonRow[] = [...today, ...(input.absent ?? []).filter((a) => a.day === input.day)]
  const top = Math.max(8, ...today.map((m) => m.lesson))
  const lessons = Array.from({ length: top + 1 }, (_, i) => i).filter((l) => l > 0 || todayAll.some((m) => m.lesson === 0))

  const rows = [...input.students]
    .sort((a, b) => collator.compare(a.name, b.name))
    .map((s) => {
      const own = today.filter((m) => m.student_id === s.id)
      const away = missed.on(s.id, input.day)
      const at = (l: number): ReportCell => {
        const here = own.filter((m) => m.lesson === l).map((m) => m.color)
        return COLORS.find((c) => here.includes(c)) ?? (away.includes(l) ? 'absent' : null)
      }
      return { name: s.name, marks: lessons.map(at), absent: away.length, day: input.colorOf(s.id, input.day) }
    })

  const totals = COLORS.map((color) => {
    const perLesson = lessons.map((_, i) => rows.filter((r) => r.marks[i] === color).length)
    return {
      color,
      perLesson,
      marks: perLesson.reduce((a, b) => a + b, 0),
      students: rows.filter((r) => r.day?.color === color).length,
    }
  })
  const absentPerLesson = lessons.map((_, i) => rows.filter((r) => r.marks[i] === 'absent').length)
  const absent = {
    perLesson: absentPerLesson,
    lessons: absentPerLesson.reduce((a, b) => a + b, 0),
    students: rows.filter((r) => r.absent > 0).length,
  }
  const subjects = lessons.map((l) => {
    const seen = new Map<string, number>()
    for (const m of todayAll) if (m.lesson === l && m.subject) seen.set(m.subject, (seen.get(m.subject) ?? 0) + 1)
    return [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  })
  const names = new Map(input.students.map((s) => [s.id, s.name]))
  const notes = todayAll
    .filter((m) => m.note && names.has(m.student_id))
    .map((m) => ({ name: names.get(m.student_id)!, lesson: m.lesson, note: m.note! }))
    .filter((n, i, all) => all.findIndex((x) => x.name === n.name && x.lesson === n.lesson && x.note === n.note) === i)
    .sort((a, b) => collator.compare(a.name, b.name) || a.lesson - b.lesson)
  return { className: input.className, day: input.day, lessons, rows, totals, absent, subjects, notes }
}
