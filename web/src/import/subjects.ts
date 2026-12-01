// A "ריכוז התנהגות" upload has a count per subject and no lesson numbers.
// The teacher's rule: the subject column next to the names is the first
// lessons, and "ירוק: 2" is two lessons, so subjects fill lessons 1, 2, 3…
// in order. The teacher can then fix what the export got wrong, in the upload
// preview: the order, a subject's number of lessons (fewer than its marks, or
// none, deletes the extra marks), where it starts (a free period), and a
// subject that ran in parallel to another (two groups in the same lessons).
//
// The plan a teacher saves becomes the class timetable for that weekday
// (lesson_plans), so the next upload of that weekday starts from it. One
// version of the export lists the subjects alphabetically, which only the
// timetable can put right. Two columns of one subject (two teachers) that no
// student has marks in both of are parallel groups, set so from the start.
import { ImportError } from './parseWorkbook'
import { COLORS, studentKey, type Color, type OtherGroupLesson, type ParsedMark, type ParsedWeek, type SubjectCounts } from './types'
import { addDays, weekday } from '@/lib/dates'

export const MAX_LESSON = 12

export interface PlanItem {
  name: string
  /** How many lessons the subject had that day; 0 leaves it out (its marks are not saved). */
  lessons: number
  /** Its first lesson; null: right after the subject before it (or 1 for the first). */
  start: number | null
  /**
   * Another subject it ran in parallel to (two groups): it starts with that
   * subject's first lesson, or at `start` when set (a shorter group that had
   * the second lesson).
   */
  parallelWith?: string | null
}

export interface Placed {
  name: string
  lessons: number[]
}

/** "אנגלית - the teachers" → "אנגלית". */
export const subjectTitle = (name: string) => name.split(/\s+[-–—]\s*/)[0].trim() || name
/** "אנגלית - the teachers" → "the teachers"; '' when the column has none. */
export const subjectTeachers = (name: string) => name.split(/\s+[-–—]\s*/).slice(1).join(' - ').trim()

const total = (c: Partial<Record<string, number>>) => Object.values(c).reduce<number>((a, b) => a + (b ?? 0), 0)

/** The most marks any student got in the subject: how many lessons it had. */
export function lessonsIn(subject: SubjectCounts): number {
  return Math.max(0, ...Object.values(subject.counts).map(total))
}

const studentsIn = (s: SubjectCounts) => new Set(Object.keys(s.counts).filter((k) => total(s.counts[k]) > 0))

/**
 * The earlier subject this one is a parallel group of: the same subject
 * (another teacher), both with marks, and no student marked in both.
 */
function groupPartner(subjects: SubjectCounts[], i: number, plan: PlanItem[]): string | null {
  const mine = studentsIn(subjects[i])
  if (mine.size === 0) return null
  for (let j = 0; j < i; j++) {
    if (plan[j].parallelWith || subjectTitle(subjects[j].name) !== subjectTitle(subjects[i].name)) continue
    const theirs = studentsIn(subjects[j])
    if (theirs.size > 0 && ![...mine].some((k) => theirs.has(k))) return subjects[j].name
  }
  return null
}

/**
 * Subjects in the file's order, one after the other from lesson 1. Subjects
 * with no marks get no lessons (not held that day, as far as the file tells),
 * and parallel groups are found (groupPartner).
 */
export function defaultPlan(subjects: SubjectCounts[]): PlanItem[] {
  const plan: PlanItem[] = []
  subjects.forEach((s, i) => plan.push({ name: s.name, lessons: lessonsIn(s), start: null, parallelWith: groupPartner(subjects, i, plan) }))
  return plan
}

/**
 * The plan for this upload from the class timetable of its weekday: the
 * timetable's order, lessons, starts and parallel groups for the subjects
 * this file has; subjects it doesn't know come after, as the file has them.
 * A subject never gets fewer lessons than this file's marks need; one with no
 * marks today keeps its lessons (no one marked in them is no one's absence).
 */
export function planFromTimetable(saved: PlanItem[] | null, subjects: SubjectCounts[]): PlanItem[] {
  const fresh = defaultPlan(subjects)
  if (!saved?.length) return fresh
  const here = new Set(subjects.map((s) => s.name))
  const known = saved.filter((p) => here.has(p.name))
  if (known.length === 0) return fresh
  const plan: PlanItem[] = known.map((p) => ({
    name: p.name,
    lessons: Math.min(MAX_LESSON, Math.max(Number(p.lessons) || 0, fresh.find((f) => f.name === p.name)!.lessons)),
    start: typeof p.start === 'number' ? p.start : null,
    parallelWith: p.parallelWith && here.has(p.parallelWith) ? p.parallelWith : null,
  }))
  const knownCount = plan.length
  for (const f of fresh) if (!plan.some((p) => p.name === f.name)) plan.push({ ...f, parallelWith: null })
  // A subject new to the timetable may be a parallel group of one before it.
  const ordered = plan.map((p) => subjects.find((s) => s.name === p.name)!)
  for (let i = knownCount; i < plan.length; i++) plan[i].parallelWith = groupPartner(ordered, i, plan)
  // A link to a subject that isn't before it (or is itself a group) means nothing.
  return plan.map((p, i) => (p.parallelWith && partnerOf(plan, i) === null ? { ...p, parallelWith: null } : p))
}

/**
 * What to keep as the class timetable after saving with `plan`: the plan,
 * then the subjects of the old timetable this file didn't have, so a file
 * that leaves out a column (no one got that color in it) doesn't erase it.
 */
export function timetableAfter(plan: PlanItem[], saved: PlanItem[] | null): PlanItem[] {
  const names = new Set(plan.map((p) => p.name))
  return [...plan, ...(saved ?? []).filter((p) => !names.has(p.name))].map((p) => ({
    name: p.name,
    lessons: p.lessons,
    start: p.start ?? null,
    parallelWith: p.parallelWith ?? null,
  }))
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
    const first = partner !== null ? (item.start ?? placed[partner].lessons[0] ?? next) : (item.start ?? next)
    placed.push({ name: item.name, lessons: Array.from({ length: item.lessons }, (_, k) => first + k) })
    next = partner !== null ? Math.max(next, first + item.lessons) : first + item.lessons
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
    if (all === 0) continue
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
  const otherGroups = otherGroupLessons(plan, week.dateless.subjects, day, week.students.map((s) => s.fullName))
  const startsOn = addDays(day, -weekday(day))
  return { ...week, startsOn, endsOn: addDays(startsOn, 6), marks, otherGroups, dateless: undefined, coverDays: [day] }
}

/**
 * Parallel groups of different lengths: the lessons of a group a student
 * wasn't in. A student marked in a group is expected in its lessons only; a
 * student marked in none is expected in the lessons every group had (absent
 * there, and nowhere else).
 */
export function otherGroupLessons(plan: PlanItem[], subjects: SubjectCounts[], day: string, students: string[]): OtherGroupLesson[] {
  const placed = placePlan(plan)
  const out: OtherGroupLesson[] = []
  plan.forEach((item, lead) => {
    if (partnerOf(plan, lead) !== null || item.lessons === 0) return
    const members = plan.flatMap((p, i) => ((i === lead || partnerOf(plan, i) === lead) && p.lessons > 0 ? [i] : []))
    if (members.length < 2) return
    const lessonsOf = (i: number) => placed[i].lessons
    const all = [...new Set(members.flatMap(lessonsOf))]
    const common = all.filter((l) => members.every((i) => lessonsOf(i).includes(l)))
    for (const fullName of students) {
      const key = studentKey({ nationalId: null, fullName })
      const mine = members.filter((i) => total(subjects.find((s) => s.name === plan[i].name)?.counts[key] ?? {}) > 0)
      const expected = new Set(mine.length ? mine.flatMap(lessonsOf) : common)
      for (const lesson of all) if (!expected.has(lesson)) out.push({ nationalId: null, fullName, day, lesson })
    }
  })
  return out
}
