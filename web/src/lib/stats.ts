import type { Color } from '@/import/types'
import { addDays, weekStart } from './dates'
import { emptyCounts, type Counts } from './status'

export type Range = 'week' | 'month' | 'quarter' | 'all'

export const RANGE_LABEL: Record<Range, string> = {
  week: 'שבוע אחרון',
  month: 'חודש אחרון',
  quarter: '3 חודשים',
  all: 'כל הזמן',
}

export interface StatMark {
  color: Color
  /** The day of the lesson; a mark from a file without dates falls back to its week's Sunday. */
  date: string
}

/** Lessons a student missed on one day (lib/absence.ts, student_absences). */
export interface StatAbsence {
  date: string
  lessons: number
}

/** What the statistics show: a color, or absences. */
export type Measure = Color | 'absent'

export interface StatPoint {
  /** First and last day the point covers. */
  from: string
  to: string
  counts: Counts
  /** Marked lessons in the point; 0 means no data, and the point has no percentage. */
  total: number
  /** Lessons missed: held, with no mark for the student. */
  absent: number
}

export interface Stats {
  from: string | null
  to: string
  counts: Counts
  total: number
  absent: number
  /** Days for the last week, weeks (Sunday to Saturday) otherwise. */
  points: StatPoint[]
  unit: 'day' | 'week'
}

/** Share of the lessons with a mark that got this color, 0 to 100; null when nothing was marked. */
export function percent(counts: Counts, total: number, color: Color): number | null {
  return total ? (counts[color] / total) * 100 : null
}

type Tally = { counts: Counts; total: number; absent: number }

/**
 * The share a measure takes: a color's share of the marked lessons (the
 * lessons the student was there for), or the absences' share of the lessons
 * held (marked plus missed). Null when there is nothing to share.
 */
export function share(t: Tally, m: Measure): number | null {
  if (m !== 'absent') return percent(t.counts, t.total, m)
  const held = t.total + t.absent
  return held ? (t.absent / held) * 100 : null
}

/** The lessons a measure counts, and out of how many. */
export function partOf(t: Tally, m: Measure): [number, number] {
  return m === 'absent' ? [t.absent, t.total + t.absent] : [t.counts[m], t.total]
}

/**
 * A student's marks and absences over a time range. A color's share counts
 * only lessons with a mark; a lesson with no mark is an absence, counted on
 * its own (lib/absence.ts), never as a color.
 */
export function studentStats(marks: StatMark[], range: Range, today: string, missed: StatAbsence[] = []): Stats {
  const earliest = [...marks.map((m) => m.date), ...missed.map((a) => a.date)].reduce<string | null>(
    (min, d) => (min === null || d < min ? d : min),
    null,
  )
  const from =
    range === 'week' ? addDays(today, -6) : range === 'month' ? addDays(today, -29) : range === 'quarter' ? addDays(today, -89) : earliest
  const within = (d: string, a: string | null, b: string) => (a === null || d >= a) && d <= b
  const inRange = marks.filter((m) => within(m.date, from, today))
  const missedInRange = missed.filter((a) => within(a.date, from, today))

  const tally = (a: string | null, b: string): Tally => {
    const counts = emptyCounts()
    const list = inRange.filter((m) => within(m.date, a, b))
    for (const m of list) counts[m.color]++
    const absent = missedInRange.filter((x) => within(x.date, a, b)).reduce((n, x) => n + x.lessons, 0)
    return { counts, total: list.length, absent }
  }

  const unit = range === 'week' ? 'day' : 'week'
  const points: StatPoint[] = []
  if (from !== null) {
    if (unit === 'day') {
      for (let d = from; d <= today; d = addDays(d, 1)) points.push({ from: d, to: d, ...tally(d, d) })
    } else {
      for (let s = weekStart(from); s <= today; s = addDays(s, 7)) {
        const start = s < from ? from : s
        const end = addDays(s, 6) > today ? today : addDays(s, 6)
        points.push({ from: start, to: end, ...tally(start, end) })
      }
    }
  }
  return { from, to: today, ...tally(from, today), points, unit }
}
