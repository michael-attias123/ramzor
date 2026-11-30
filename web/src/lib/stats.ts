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

export interface StatPoint {
  /** First and last day the point covers. */
  from: string
  to: string
  counts: Counts
  /** Marked lessons in the point; 0 means no data, and the point has no percentage. */
  total: number
}

export interface Stats {
  from: string | null
  to: string
  counts: Counts
  total: number
  /** Days for the last week, weeks (Sunday to Saturday) otherwise. */
  points: StatPoint[]
  unit: 'day' | 'week'
}

/** Share of the lessons with a mark that got this color, 0 to 100; null when nothing was marked. */
export function percent(counts: Counts, total: number, color: Color): number | null {
  return total ? (counts[color] / total) * 100 : null
}

/**
 * A student's marks over a time range. Only lessons that have a mark count:
 * a lesson with no mark is no data, not a green one, so it is left out of
 * every share.
 */
export function studentStats(marks: StatMark[], range: Range, today: string): Stats {
  const earliest = marks.reduce<string | null>((min, m) => (min === null || m.date < min ? m.date : min), null)
  const from =
    range === 'week' ? addDays(today, -6) : range === 'month' ? addDays(today, -29) : range === 'quarter' ? addDays(today, -89) : earliest
  const inRange = marks.filter((m) => (from === null || m.date >= from) && m.date <= today)

  const tally = (list: StatMark[]) => {
    const counts = emptyCounts()
    for (const m of list) counts[m.color]++
    return { counts, total: list.length }
  }

  const unit = range === 'week' ? 'day' : 'week'
  const points: StatPoint[] = []
  if (from !== null) {
    if (unit === 'day') {
      for (let d = from; d <= today; d = addDays(d, 1)) points.push({ from: d, to: d, ...tally(inRange.filter((m) => m.date === d)) })
    } else {
      for (let s = weekStart(from); s <= today; s = addDays(s, 7)) {
        const start = s < from ? from : s
        const end = addDays(s, 6) > today ? today : addDays(s, 6)
        points.push({ from: start, to: end, ...tally(inRange.filter((m) => m.date >= start && m.date <= end)) })
      }
    }
  }
  return { from, to: today, ...tally(inRange), points, unit }
}
