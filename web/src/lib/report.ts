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
}

const COLORS: Color[] = ['red', 'yellow', 'green']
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
  marks: { student_id: string; color: Color; day: string | null; lesson: number; week_id?: string }[]
  /** Lessons of another group (parallel groups): not absences. */
  otherGroups?: OtherGroupRow[]
  colorOf: (studentId: string, day: string) => DayColor | null
}): DayReport {
  const today = input.marks.filter((m) => m.day === input.day)
  const missed = absences(input.marks, input.otherGroups)
  const top = Math.max(8, ...today.map((m) => m.lesson))
  const lessons = Array.from({ length: top + 1 }, (_, i) => i).filter((l) => l > 0 || today.some((m) => m.lesson === 0))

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
  return { className: input.className, day: input.day, lessons, rows, totals, absent }
}
