// A "ריכוז התנהגות" upload has a count per subject and no lesson numbers.
// The teacher's rule: the subject column next to the names is the first
// lessons, and "ירוק: 2" is two lessons, so subjects fill lessons 1, 2, 3…
// in order. The teacher can then fix what the export got wrong, in the upload
// preview: the order, a subject's number of lessons (fewer than its marks, or
// none, deletes the extra marks), where it starts (a free period), and a
// subject that ran in parallel to another (two groups in the same lessons).
import { ImportError } from './parseWorkbook'
import { COLORS, studentKey, type Color, type ParsedMark, type ParsedWeek, type SubjectCounts } from './types'
import { addDays, weekday } from '@/lib/dates'

export const MAX_LESSON = 12

export interface PlanItem {
  name: string
  /** How many lessons the subject had that day; 0 leaves it out (its marks are not saved). */
  lessons: number
  /** Its first lesson; null: right after the subject before it (or 1 for the first). */
  start: number | null
  /** Another subject it ran in parallel to (two groups): it takes that subject's lessons. */
  parallelWith?: string | null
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
  return subjects.map((s) => ({ name: s.name, lessons: lessonsIn(s), start: null, parallelWith: null }))
}

/** The subject whose lessons this one shares, if it comes earlier in the plan; else null. */
function partnerOf(plan: PlanItem[], i: number): number | null {
  const name = plan[i].parallelWith
  if (!name) return null
  const k = plan.findIndex((p) => p.name === name)
  return k >= 0 && k < i && !plan[k].parallelWith ? k : null
}

/** The lesson numbers each subject gets. A parallel subject starts with its partner's first lesson. */
export function placePlan(plan: PlanItem[]): Placed[] {
  let next = 1
  const placed: Placed[] = []
  plan.forEach((item, i) => {
    const partner = partnerOf(plan, i)
    const first = partner !== null ? (placed[partner].lessons[0] ?? next) : (item.start ?? next)
    placed.push({ name: item.name, lessons: Array.from({ length: item.lessons }, (_, k) => first + k) })
    next = Math.max(partner !== null ? next : first, first + item.lessons)
  })
  return placed
}

/** Subjects that may share lessons: a subject and those in parallel to it. */
const groupOf = (plan: PlanItem[], i: number) => {
  const partner = partnerOf(plan, i)
  return partner !== null ? plan[partner].name : plan[i].name
}

/** Why the plan can't be saved, as one sentence; null when it can. */
export function planProblem(plan: PlanItem[]): string | null {
  const placed = placePlan(plan)
  for (const p of placed) {
    if (p.lessons.some((l) => l > MAX_LESSON)) return `השיעורים של ${subjectTitle(p.name)} עוברים את שיעור ${MAX_LESSON}.`
    if (p.lessons.some((l) => l < 0)) return `השיעור הראשון של ${subjectTitle(p.name)} לא יכול להיות לפני שיעור 0.`
  }
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      if (groupOf(plan, i) === groupOf(plan, j)) continue
      const both = placed[i].lessons.find((l) => placed[j].lessons.includes(l))
      if (both !== undefined) {
        return `${subjectTitle(placed[i].name)} ו${subjectTitle(placed[j].name)} נמצאים שניהם בשיעור ${both}. אם הם היו במקביל, בחרו "במקביל ל".`
      }
    }
  }
  return null
}

/** A student's marks in one subject that fit in `lessons`: red first, then yellow, then green; placed green, yellow, red. */
function fit(counts: Partial<Record<Color, number>>, lessons: number): Partial<Record<Color, number>> {
  let room = lessons
  const kept: Partial<Record<Color, number>> = {}
  for (const color of ['red', 'yellow', 'green'] as Color[]) {
    kept[color] = Math.min(counts[color] ?? 0, room)
    room -= kept[color]!
  }
  return kept
}

/**
 * What saving this plan will drop, as sentences: marks of a subject given
 * fewer lessons than its marks (or none), and a student marked in two
 * parallel subjects in the same lesson. Not errors: the teacher chose it.
 */
export function planWarnings(plan: PlanItem[], subjects: SubjectCounts[]): string[] {
  const out: string[] = []
  for (const item of plan) {
    const s = subjects.find((x) => x.name === item.name)
    if (!s) continue
    const all = Object.values(s.counts).reduce((n, c) => n + total(c), 0)
    const kept = Object.values(s.counts).reduce((n, c) => n + total(fit(c, item.lessons)), 0)
    if (item.lessons === 0) out.push(`${subjectTitle(item.name)} לא יישמר (${all} סימונים יימחקו).`)
    else if (kept < all) out.push(`ב${subjectTitle(item.name)} יש יותר סימונים משיעורים: ${all - kept} סימונים יימחקו (קודם ירוקים).`)
  }
  const clashes = buildMarks(plan, subjects, '0000-00-00', new Map()).clashes
  if (clashes) out.push(`${clashes} סימונים של תלמידים שסומנו בשני מקצועות מקבילים באותו שיעור לא יישמרו.`)
  return out
}

function buildMarks(plan: PlanItem[], subjects: SubjectCounts[], day: string, names: Map<string, string>) {
  const marks: ParsedMark[] = []
  const taken = new Set<string>()
  let clashes = 0
  placePlan(plan).forEach((placed, i) => {
    const subject = subjects.find((s) => s.name === placed.name)
    if (!subject) return
    for (const [key, counts] of Object.entries(subject.counts)) {
      const kept = fit(counts, plan[i].lessons)
      let k = 0
      for (const color of COLORS) {
        for (let n = 0; n < (kept[color] ?? 0); n++) {
          const lesson = placed.lessons[k++]
          // In parallel subjects a student is in one group; a second mark in the same lesson is dropped.
          if (taken.has(`${key}|${lesson}`)) {
            clashes++
            continue
          }
          taken.add(`${key}|${lesson}`)
          marks.push({ nationalId: null, fullName: names.get(key) ?? key.replace(/^name:/, ''), color, day, lesson })
        }
      }
    }
  })
  return { marks, clashes }
}

/**
 * Makes the dateless upload's marks: the picked day, and for each subject
 * its lessons in order. A student fills them green first, then yellow, then
 * red; lessons left over are absences (lib/absence.ts), which is also how a
 * student in the other group of a parallel lesson is present and not absent.
 * The week becomes the one around the picked day.
 */
export function withSummaryDay(week: ParsedWeek, day: string, plan: PlanItem[]): ParsedWeek {
  if (!week.dateless) return week
  const problem = planProblem(plan)
  if (problem) throw new ImportError(problem)
  const names = new Map(week.students.map((s) => [studentKey(s), s.fullName]))
  const { marks } = buildMarks(plan, week.dateless.subjects, day, names)
  const startsOn = addDays(day, -weekday(day))
  return { ...week, startsOn, endsOn: addDays(startsOn, 6), marks, dateless: undefined, coverDays: [day] }
}
