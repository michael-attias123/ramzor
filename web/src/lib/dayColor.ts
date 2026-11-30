import type { Color } from '@/import/types'
import { emptyCounts, statusOf, type Counts, type Thresholds } from './status'

export interface DayColor {
  color: Color
  /** Set by the teacher, not worked out from the marks. */
  manual: boolean
}

interface Mark {
  student_id: string
  color: Color
  day: string | null
}

/**
 * The color of each student's day in one week: the teacher's own choice when
 * there is one, else the daily rule on that day's marks. A day with no marks
 * in the whole class and no choice by hand has no color (null): no lessons
 * were marked, so calling everyone green would say nothing. Nor does a
 * student with no mark that day while the class had lessons: they missed the
 * whole day (lib/absence.ts), which is not green either. In a week whose files
 * had lessons without a day this can't be told, and the rule applies as before.
 *
 * `manual` is keyed "studentId|day"; a null value means "back to automatic"
 * (a clear still being saved).
 */
export function dayColorsOf(marks: Mark[], rule: Thresholds, manual: Map<string, Color | null>) {
  const counts = new Map<string, Counts>()
  const active = new Set<string>()
  const undated = marks.some((m) => !m.day)
  for (const m of marks) {
    if (!m.day) continue
    active.add(m.day)
    const key = `${m.student_id}|${m.day}`
    const c = counts.get(key) ?? emptyCounts()
    c[m.color]++
    counts.set(key, c)
  }
  return (studentId: string, day: string): DayColor | null => {
    const key = `${studentId}|${day}`
    const own = manual.get(key) ?? null
    if (own) return { color: own, manual: true }
    if (!active.has(day)) return null
    if (!undated && !counts.has(key)) return null
    return { color: statusOf(counts.get(key) ?? emptyCounts(), rule), manual: false }
  }
}
