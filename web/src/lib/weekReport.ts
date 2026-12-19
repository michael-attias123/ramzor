import type { Color } from '@/import/types'
import type { DayColor } from './dayColor'
import { dayCard, type DayItem } from './dayCard'
import { lessonDetails, type LessonDetails } from './details'
import { addDays, weekday } from './dates'
import { DAY_LETTERS, dayMonth, dayName, missesPhrase, weekRange } from './format'
import { emptyCounts, type Counts, type Status } from './status'

const COLORS: Color[] = ['red', 'yellow', 'green']
const WORD: Record<Color, string> = { red: 'אדום', yellow: 'צהוב', green: 'ירוק' }
const collator = new Intl.Collator('he')

interface Row extends LessonDetails {
  student_id: string
  day: string | null
  lesson: number
}

/**
 * The school days of a week: Sunday to Friday, and Saturday too when anyone
 * has a mark or an absence on it.
 */
export function weekDays(startsOn: string, rows: { day: string | null }[]): string[] {
  const days = Array.from({ length: 6 }, (_, i) => addDays(startsOn, i))
  const saturday = addDays(startsOn, 6)
  return rows.some((r) => r.day === saturday) ? [...days, saturday] : days
}

/**
 * "שבוע 29/11–05/12". The range is isolated left to right (U+2066 … U+2069):
 * in a right-to-left line, two dates around a dash otherwise come out
 * reversed, in the drawn image and in the message next to it alike.
 */
export const ltr = (text: string) => `\u2066${text}\u2069`
export const weekHeading = (startsOn: string) => `שבוע ${ltr(weekRange(startsOn, addDays(startsOn, 6)))}`

/** "2 אדום · 1 צהוב · 4 ירוק · חיסור אחד" */
export function countsPhrase(counts: Counts, absent: number): string {
  const parts = COLORS.filter((c) => counts[c] > 0).map((c) => `${counts[c]} ${WORD[c]}`)
  if (absent) parts.push(missesPhrase(absent))
  return parts.length ? parts.join(' · ') : 'אין סימונים השבוע'
}

// ---------------------------------------------------------------------------
// The class's week: a row per student.

export interface WeekReportRow {
  id: string
  name: string
  /** Each of the report's days: the student's day color, or null. */
  days: (DayColor | null)[]
  counts: Counts
  absent: number
  status: Status
  /** -1 better than last week, 1 worse, 0 the same or no last week. */
  trend: -1 | 0 | 1
}

export interface WeekReport {
  className: string
  startsOn: string
  endsOn: string
  days: string[]
  rows: WeekReportRow[]
  totals: {
    /** For each color: students with that day color on each day, all its marks, students in that status. */
    colors: { color: Color; perDay: number[]; marks: number; students: number }[]
    /** Lessons missed in all, and students who missed at least one. */
    absent: { lessons: number; students: number }
  }
  /** The teachers' notes of the week, by student, day and lesson. */
  notes: { name: string; day: string; lesson: number; note: string }[]
}

/**
 * The whole class over one week: for each student (the week's class list),
 * each day's color, the counts per color, the absences, the week's status and
 * the change from last week; then the totals. Statuses and counts come from
 * the class view (hooks: useClassWeek), so the report says what it says.
 */
export function buildWeekReport(input: {
  className: string
  startsOn: string
  students: { id: string; name: string; counts: Counts; absent: number; status: Status; trend: -1 | 0 | 1 }[]
  /** The week's colors and explicit absences, every student: for the days shown and the notes. */
  marks: Row[]
  absent?: Row[]
  colorOf: (studentId: string, day: string) => DayColor | null
}): WeekReport {
  const all = [...input.marks, ...(input.absent ?? [])]
  const days = weekDays(input.startsOn, all)
  const rows = [...input.students]
    .sort((a, b) => collator.compare(a.name, b.name))
    .map((s) => ({ ...s, days: days.map((d) => input.colorOf(s.id, d)) }))

  const colors = COLORS.map((color) => ({
    color,
    perDay: days.map((_, i) => rows.filter((r) => r.days[i]?.color === color).length),
    marks: rows.reduce((n, r) => n + r.counts[color], 0),
    students: rows.filter((r) => r.status === color).length,
  }))
  const names = new Map(input.students.map((s) => [s.id, s.name]))
  const notes = all
    .filter((m): m is Row & { day: string; note: string } => !!m.note && !!m.day && names.has(m.student_id))
    .map((m) => ({ name: names.get(m.student_id)!, day: m.day, lesson: m.lesson, note: m.note }))
    .filter((n, i, list) => list.findIndex((x) => x.name === n.name && x.day === n.day && x.lesson === n.lesson && x.note === n.note) === i)
    .sort((a, b) => collator.compare(a.name, b.name) || a.day.localeCompare(b.day) || a.lesson - b.lesson)

  return {
    className: input.className,
    startsOn: input.startsOn,
    endsOn: addDays(input.startsOn, 6),
    days,
    rows,
    totals: {
      colors,
      absent: { lessons: rows.reduce((n, r) => n + r.absent, 0), students: rows.filter((r) => r.absent > 0).length },
    },
    notes,
  }
}

// ---------------------------------------------------------------------------
// One student's week, as it is shared (an image in a chat) or downloaded (PDF).

export interface WeekCardDay {
  day: string
  /** "א׳ 29/11" */
  label: string
  items: DayItem[]
  allDayAbsent: boolean
  dayColor: Color | null
  manual: boolean
}

export interface WeekCard {
  className: string
  name: string
  startsOn: string
  /** "שבוע 29/11–05/12" */
  heading: string
  status: Status
  trend: -1 | 0 | 1
  /** "2 אדום · 1 צהוב · 4 ירוק · חיסור אחד" */
  summary: string
  /** The days with something to show (a mark, an absence, a day color), in order. */
  days: WeekCardDay[]
  /** Marks from an old export with no day: lesson numbers for the whole week. */
  undated: DayItem[]
  /** "יום שני 30/11 · שיעור 3 · אנגלית · נכח אבל לא עבד" */
  notes: string[]
  /** The message next to the image. */
  text: string
}

export function weekCard(input: {
  className: string
  name: string
  startsOn: string
  status: Status
  trend: -1 | 0 | 1
  /** The student's colors this week, with their details. */
  marks: ({ color: Color; day: string | null; lesson: number } & LessonDetails)[]
  /** The student's explicit absences this week, for their notes. */
  absentRows?: ({ day: string; lesson: number } & LessonDetails)[]
  /** Lessons the student missed on a day, and every lesson the class had then (lib/absence.ts). */
  absentOn: (day: string) => number[]
  heldOn: (day: string) => number[]
  dayColorOf: (day: string) => DayColor | null
}): WeekCard {
  const absentRows = input.absentRows ?? []
  const all = [...input.marks, ...absentRows]
  const counts = emptyCounts()
  for (const m of input.marks) counts[m.color]++
  let absent = 0

  const days: WeekCardDay[] = []
  for (const day of weekDays(input.startsOn, all)) {
    const card = dayCard({
      className: input.className,
      name: input.name,
      day,
      marks: input.marks.filter((m) => m.day === day),
      absentRows: absentRows.filter((a) => a.day === day),
      absent: input.absentOn(day),
      held: input.heldOn(day),
      dayColor: input.dayColorOf(day),
    })
    absent += input.absentOn(day).length
    const color = input.dayColorOf(day)
    if (!card.items.length && !card.allDayAbsent && !color) continue
    days.push({
      day,
      label: `${DAY_LETTERS[weekday(day)]} ${dayMonth(day)}`,
      items: card.items,
      allDayAbsent: card.allDayAbsent,
      dayColor: color?.color ?? null,
      manual: Boolean(color?.manual),
    })
  }

  const noted = all.filter((r): r is typeof r & { day: string } => !!r.note && !!r.day)
  const slots = [...new Set(noted.map((r) => `${r.day}|${String(r.lesson).padStart(2, '0')}`))].sort()
  const notes = slots.map((slot) => {
    const [day, lesson] = [slot.slice(0, 10), Number(slot.slice(11))]
    return `יום ${dayName(day)} ${dayMonth(day)} · שיעור ${lesson} · ${lessonDetails(all.filter((r) => r.day === day && r.lesson === lesson))}`
  })

  const heading = weekHeading(input.startsOn)
  return {
    className: input.className,
    name: input.name,
    startsOn: input.startsOn,
    heading,
    status: input.status,
    trend: input.trend,
    summary: countsPhrase(counts, absent),
    days,
    undated: input.marks.filter((m) => m.day === null).map((m) => ({ lesson: m.lesson, color: m.color })).sort((a, b) => a.lesson - b.lesson),
    notes,
    text: `${input.name} · ${heading}`,
  }
}

/** A student's week card from the class's week (hooks: useClassWeek), the same on every screen. */
export function studentWeekCard(input: {
  className: string
  startsOn: string
  student: { id: string; name: string; status: Status; trend: -1 | 0 | 1 }
  /** The week's colors and explicit absences, every student. */
  marks: (Row & { color: Color })[]
  absent: (Row & { day: string })[]
  missed: { on: (studentId: string, day: string) => number[]; held: (day: string) => number[] }
  colorOf: (studentId: string, day: string) => DayColor | null
}): WeekCard {
  const { student } = input
  return weekCard({
    className: input.className,
    name: student.name,
    startsOn: input.startsOn,
    status: student.status,
    trend: student.trend,
    marks: input.marks.filter((m) => m.student_id === student.id),
    absentRows: input.absent.filter((a) => a.student_id === student.id),
    absentOn: (d) => input.missed.on(student.id, d),
    heldOn: (d) => input.missed.held(d),
    dayColorOf: (d) => input.colorOf(student.id, d),
  })
}
