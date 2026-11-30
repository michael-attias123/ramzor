import type { Color } from '@/import/types'

export type Status = Color

export interface Thresholds {
  /** At least this many red marks in a week: red. */
  red_min_red: number
  /** Otherwise, at least this many red marks: yellow. */
  yellow_min_red: number
  /** Otherwise, at least this many yellow marks: yellow. */
  yellow_min_yellow: number
}

export const DEFAULT_THRESHOLDS: Thresholds = { red_min_red: 3, yellow_min_red: 1, yellow_min_yellow: 2 }

/** The same rule for a single day, with its own (lower) defaults. */
export const DEFAULT_DAY_RULE: Thresholds = { red_min_red: 2, yellow_min_red: 1, yellow_min_yellow: 1 }

export interface Settings {
  week: Thresholds
  day: Thresholds
}

export interface Counts {
  green: number
  yellow: number
  red: number
}

export const emptyCounts = (): Counts => ({ green: 0, yellow: 0, red: 0 })

/** The one rule both the class and the student view use. */
export function statusOf(counts: Counts, t: Thresholds): Status {
  if (counts.red >= t.red_min_red) return 'red'
  if (counts.red >= t.yellow_min_red || counts.yellow >= t.yellow_min_yellow) return 'yellow'
  return 'green'
}

/**
 * A student's color for one day: the teacher's own choice when there is one,
 * else the daily rule applied to that day's marks.
 */
export function dayColor(counts: Counts, rule: Thresholds, manual: Status | null | undefined): Status {
  return manual ?? statusOf(counts, rule)
}

export const STATUS_ORDER: Record<Status, number> = { red: 0, yellow: 1, green: 2 }

/** -1 better than last week, 1 worse, 0 the same. */
export function trend(now: Status, before: Status | undefined): -1 | 0 | 1 {
  if (!before) return 0
  return Math.sign(STATUS_ORDER[before] - STATUS_ORDER[now]) as -1 | 0 | 1
}

export function countMarks(marks: { student_id: string; color: Color }[]): Map<string, Counts> {
  const out = new Map<string, Counts>()
  for (const m of marks) {
    const c = out.get(m.student_id) ?? emptyCounts()
    c[m.color]++
    out.set(m.student_id, c)
  }
  return out
}
