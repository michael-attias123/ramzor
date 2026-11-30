import type { Color } from '@/import/types'
import type { DayColor } from './dayColor'

export interface DayReportRow {
  name: string
  /** The mark in each of the report's lessons, in order. */
  marks: (Color | null)[]
  day: DayColor | null
}

export interface DayReport {
  className: string
  day: string
  lessons: number[]
  rows: DayReportRow[]
  /** For each color: how many marks in each lesson, and how many students have it as their day color. */
  totals: { color: Color; perLesson: number[]; marks: number; students: number }[]
}

const COLORS: Color[] = ['red', 'yellow', 'green']
const collator = new Intl.Collator('he')

/**
 * The whole class on one day, as a table: a row per student with the mark in
 * each lesson (1 to 8, and 0 when anyone was marked in it) and the day's
 * color, then a total per color.
 */
export function buildDayReport(input: {
  className: string
  day: string
  students: { id: string; name: string }[]
  marks: { student_id: string; color: Color; day: string | null; lesson: number }[]
  colorOf: (studentId: string, day: string) => DayColor | null
}): DayReport {
  const today = input.marks.filter((m) => m.day === input.day)
  const top = Math.max(8, ...today.map((m) => m.lesson))
  const lessons = Array.from({ length: top + 1 }, (_, i) => i).filter((l) => l > 0 || today.some((m) => m.lesson === 0))

  const rows = [...input.students]
    .sort((a, b) => collator.compare(a.name, b.name))
    .map((s) => {
      const own = today.filter((m) => m.student_id === s.id)
      const at = (l: number) => {
        const here = own.filter((m) => m.lesson === l).map((m) => m.color)
        return COLORS.find((c) => here.includes(c)) ?? null
      }
      return { name: s.name, marks: lessons.map(at), day: input.colorOf(s.id, input.day) }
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
  return { className: input.className, day: input.day, lessons, rows, totals }
}
