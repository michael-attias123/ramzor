// Invented sample data for the demo: one class, 14 students, 4 weeks.
// The students match fixtures/*.xlsx (same invented IDs), so uploading the
// fixture files in the demo adds the week of 29/11 to the same students.
import { addDays } from '@/lib/dates'
import type { Db, Row } from './store'

export const DEMO_TEACHER = '00000000-0000-4000-8000-00000000d3e0'
export const DEMO_CLASS = '00000000-0000-4000-8000-0000000c1a55'
/** A second invented user of the sample class, to show that a class's users share its data. */
export const DEMO_COLLEAGUE = '00000000-0000-4000-8000-0000000c0a11'

/** auth.users and app_admins of the demo: its one signed-in user is a manager. */
export function demoUsers(): Pick<Db, 'users' | 'app_admins'> {
  return {
    users: [
      { id: DEMO_TEACHER, username: 'מורה', last_sign_in_at: new Date().toISOString() },
      { id: DEMO_COLLEAGUE, username: 'דנה', last_sign_in_at: null },
    ],
    app_admins: [{ user_id: DEMO_TEACHER }],
  }
}

/** The column defaults of class_settings. */
export const DEFAULT_SETTINGS = {
  red_min_red: 3,
  yellow_min_red: 1,
  yellow_min_yellow: 2,
  day_red_min_red: 2,
  day_yellow_min_red: 1,
  day_yellow_min_yellow: 1,
}

const STUDENTS: [string, string][] = [
  ['012345674', 'אברהמי נועה'], ['204518732', 'בן דוד יואב'], ['311298745', 'גולן מאיה'], ['208877451', 'דהן איתי'],
  ['325501987', 'הלוי שירה'], ['207733168', 'וקנין עומר'], ['318842096', 'זילברמן תמר'], ['209914573', 'חדד אורי'],
  ['326617840', 'טל ליה'], ['205569321', 'יוסף אדם'], ['319930458', 'כהן רוני'], ['206641297', 'לוי עידו'],
  ['327729016', 'מזרחי הילה'], ['208812364', 'נחום בר'],
]

// [red, yellow] per week, oldest first. null: not on that week's roster.
const PROFILE: ([number, number] | null)[][] = [
  [[0, 0], [0, 1], [0, 0], [0, 0]],
  [[2, 1], [3, 0], [4, 1], [3, 2]],
  [[0, 0], [0, 0], [0, 1], [0, 0]],
  [[1, 0], [0, 2], [3, 1], [1, 1]],
  [[0, 0], [0, 0], [0, 0], [0, 0]],
  [[0, 2], [1, 0], [0, 0], [0, 1]],
  [[0, 0], [0, 1], [0, 0], [2, 1]],
  [[0, 1], [0, 0], [0, 0], [0, 0]],
  [[0, 0], [0, 0], [1, 0], [0, 0]],
  [[1, 2], [2, 1], [1, 2], [3, 0]],
  [[0, 0], [0, 0], [0, 0], [0, 1]],
  [[3, 1], [1, 2], [0, 2], [0, 2]],
  [null, [0, 0], [0, 0], [0, 0]],
  [[0, 1], [0, 0], [0, 1], [1, 1]],
]

const WEEKS = ['2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22']

/** A small deterministic generator, so every demo starts from the same data. */
function rng(seed: number) {
  let s = seed
  return (n: number) => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff
    return s % n
  }
}

export function createSeed(): Db {
  const rand = rng(29)
  const id = (prefix: string, n: number) => `00000000-0000-4000-8000-${prefix}${String(n).padStart(12 - prefix.length, '0')}`
  const students: Row[] = STUDENTS.map(([national_id, full_name], i) => ({
    id: id('5', i + 1), class_id: DEMO_CLASS, national_id, full_name, created_at: '2026-11-02T18:00:00Z',
  }))
  const weeks: Row[] = WEEKS.map((starts_on, w) => ({
    id: id('7', w + 1), class_id: DEMO_CLASS, starts_on, ends_on: addDays(starts_on, 6),
    imported_at: `${addDays(starts_on, 6)}T19:${10 + w * 7}:00Z`, imported_by: DEMO_TEACHER,
  }))
  const week_students: Row[] = []
  const marks: Row[] = []
  weeks.forEach((week, w) => {
    students.forEach((student, i) => {
      const p = PROFILE[i][w]
      if (!p) return
      week_students.push({ week_id: week.id, class_id: DEMO_CLASS, student_id: student.id })
      const used = new Set<string>()
      // One mark per lesson per day, whatever its color, as in the exports.
      const add = (color: string, day: string, lesson: number) => {
        const key = `${day}|${lesson}`
        if (used.has(key)) return false
        used.add(key)
        marks.push({ week_id: week.id, class_id: DEMO_CLASS, student_id: student.id, color, day, lesson })
        return true
      }
      // As in the exports, a student who was there has a mark in every lesson,
      // green unless it was yellow or red; a lesson with none is an absence. A
      // few lessons, and now and then a whole day, are missed.
      const someDay = () => addDays(week.starts_on, rand(5))
      if (rand(9) === 0) {
        const day = someDay()
        for (let l = 1; l <= 7; l++) used.add(`${day}|${l}`)
      }
      for (let k = rand(3); k > 0; k--) used.add(`${someDay()}|${1 + rand(7)}`)
      const [red, yellow] = p
      for (let n = 0; n < red; ) if (add('red', someDay(), 1 + rand(7))) n++
      for (let n = 0; n < yellow; ) if (add('yellow', someDay(), 1 + rand(7))) n++
      for (let d = 0; d < 5; d++) for (let l = 1; l <= 7; l++) add('green', addDays(week.starts_on, d), l)
    })
  })
  return {
    classes: [{ id: DEMO_CLASS, name: 'ח1', created_at: '2026-09-01T08:00:00Z' }],
    class_teachers: [{ class_id: DEMO_CLASS, user_id: DEMO_TEACHER }, { class_id: DEMO_CLASS, user_id: DEMO_COLLEAGUE }],
    class_settings: [{ class_id: DEMO_CLASS, ...DEFAULT_SETTINGS }],
    students,
    weeks,
    week_students,
    marks,
    day_colors: [],
    lesson_plans: [],
    other_group_lessons: [],
    ...demoUsers(),
  }
}

/** One empty class with the default thresholds: the demo's "start from scratch". */
export function createEmptyClass(name: string): Db {
  const id = crypto.randomUUID()
  return {
    classes: [{ id, name, created_at: new Date().toISOString() }],
    class_teachers: [{ class_id: id, user_id: DEMO_TEACHER }],
    class_settings: [{ class_id: id, ...DEFAULT_SETTINGS }],
    students: [],
    weeks: [],
    week_students: [],
    marks: [],
    day_colors: [],
    lesson_plans: [],
    other_group_lessons: [],
    ...demoUsers(),
  }
}
