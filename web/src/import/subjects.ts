// A "ריכוז התנהגות" upload has a count per subject and no lesson numbers.
// The teacher's rule: the subject column next to the names is the first
// lessons, and "ירוק: 2" is two lessons, so subjects fill lessons 1, 2, 3…
// in order. The teacher can then fix the order, a subject's number of lessons
// and where it starts (a free period), in the upload preview.
import { ImportError } from './parseWorkbook'
import { COLORS, studentKey, type ParsedMark, type ParsedWeek, type SubjectCounts } from './types'
import { addDays, weekday } from '@/lib/dates'

export const MAX_LESSON = 12

export interface PlanItem {
  name: string
  /** How many lessons the subject had that day. */
  lessons: number
  /** Its first lesson; null: right after the subject before it (or 1 for the first). */
  start: number | null
}

export interface Placed {
  name: string
  lessons: number[]
}

/** "אנגלית - the teachers" → "אנגלית". */
export const subjectTitle = (name: string) => name.split(/\s+[-–—]\s*/)[0].trim() || name

const total = (c: Partial<Record<string, number>>) => Object.values(c).reduce<number>((a, b) => a + (b ?? 0), 0)

/** The most marks any student got in the subject: how many lessons it had. */
export function lessonsIn(subject: SubjectCounts): number {
  return Math.max(0, ...Object.values(subject.counts).map(total))
}

/** Subjects in the file's order, one after the other from lesson 1. */
export function defaultPlan(subjects: SubjectCounts[]): PlanItem[] {
  return subjects.map((s) => ({ name: s.name, lessons: lessonsIn(s), start: null }))
}

/** The lesson numbers each subject gets. */
export function placePlan(plan: PlanItem[]): Placed[] {
  let next = 1
  return plan.map((item) => {
    const first = item.start ?? next
    next = first + item.lessons
    return { name: item.name, lessons: Array.from({ length: item.lessons }, (_, i) => first + i) }
  })
}

/** Why the plan can't be saved, as one sentence; null when it can. */
export function planProblem(plan: PlanItem[], subjects: SubjectCounts[]): string | null {
  const placed = placePlan(plan)
  for (const p of placed) {
    if (p.lessons.some((l) => l > MAX_LESSON)) return `השיעורים של ${subjectTitle(p.name)} עוברים את שיעור ${MAX_LESSON}.`
    if (p.lessons.some((l) => l < 0)) return `השיעור הראשון של ${subjectTitle(p.name)} לא יכול להיות לפני שיעור 0.`
  }
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const both = placed[i].lessons.find((l) => placed[j].lessons.includes(l))
      if (both !== undefined) {
        return `${subjectTitle(placed[i].name)} ו${subjectTitle(placed[j].name)} נמצאים שניהם בשיעור ${both}.`
      }
    }
  }
  for (const item of plan) {
    const s = subjects.find((x) => x.name === item.name)
    const most = s ? lessonsIn(s) : 0
    if (most > item.lessons) {
      return `ב${subjectTitle(item.name)} יש תלמיד עם ${most} סימונים, אז צריך לפחות ${most} שיעורים.`
    }
  }
  return null
}

/**
 * Makes the dateless upload's marks: the picked day, and for each subject
 * its lessons in order. A student fills them green first, then yellow, then
 * red; lessons left over are absences (lib/absence.ts). The week becomes the
 * one around the picked day.
 */
export function withSummaryDay(week: ParsedWeek, day: string, plan: PlanItem[]): ParsedWeek {
  if (!week.dateless) return week
  const problem = planProblem(plan, week.dateless.subjects)
  if (problem) throw new ImportError(problem)
  const names = new Map(week.students.map((s) => [studentKey(s), s.fullName]))
  const marks: ParsedMark[] = []
  for (const placed of placePlan(plan)) {
    const subject = week.dateless.subjects.find((s) => s.name === placed.name)
    if (!subject) continue
    for (const [key, counts] of Object.entries(subject.counts)) {
      let k = 0
      for (const color of COLORS) {
        for (let n = 0; n < (counts[color] ?? 0); n++) {
          marks.push({ nationalId: null, fullName: names.get(key) ?? key.replace(/^name:/, ''), color, day, lesson: placed.lessons[k++] })
        }
      }
    }
  }
  const startsOn = addDays(day, -weekday(day))
  return { ...week, startsOn, endsOn: addDays(startsOn, 6), marks, dateless: undefined, coverDays: [day] }
}
