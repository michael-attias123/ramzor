// TypeScript port of import_week and set_mark (supabase/migrations/) for the
// demo build. Keep the guards and behaviour in step with the SQL.
import { addDays, weekStart } from '@/lib/dates'
import { absences, type OtherGroupRow } from '@/lib/absence'
import { isClassTeacher } from './client'
import { currentUserId, db, uuid } from './store'
import { DEFAULT_SETTINGS } from './seed'

class PgError extends Error {
  constructor(message: string, public code: string) {
    super(message)
  }
}

interface StudentIn {
  national_id: string | null
  full_name: string
}
interface MarkIn {
  national_id: string | null
  full_name?: string
  color: string
  day: string | null
  lesson: number
}

export function importWeek(args: Record<string, unknown>): string {
  const classId = args.p_class_id as string
  const startsOn = args.p_starts_on as string
  const endsOn = args.p_ends_on as string
  const colors = (args.p_colors ?? []) as string[]
  const students = args.p_students as StudentIn[]
  const marks = args.p_marks as MarkIn[]
  const extraDays = (args.p_days ?? []) as string[]
  const otherGroups = (args.p_other_groups ?? []) as { national_id: string | null; full_name?: string; day: string; lesson: number }[]

  if (!isClassTeacher(classId)) throw new PgError('not a teacher of this class', '42501')
  if (addDays(startsOn, 6) !== endsOn) throw new PgError('a week runs seven days', '22023')
  if (!colors.length || colors.some((c) => !['green', 'yellow', 'red'].includes(c))) throw new PgError('unknown color', '22023')
  if (!Array.isArray(students) || !students.length || !Array.isArray(marks)) {
    throw new PgError('students and marks must be arrays', '22023')
  }
  if (students.some((s) => !s.full_name?.trim())) throw new PgError('a student has no name', '22023')
  if (extraDays.some((d) => d < startsOn || d > endsOn)) throw new PgError('a day is outside the week', '22023')
  // A row names its student by ID, or by name when the file has no IDs.
  const keyOf = (r: { national_id: string | null; full_name?: string }) => r.national_id ?? `name:${(r.full_name ?? '').trim()}`
  const keys = new Set(students.map(keyOf))
  for (const m of marks) {
    const bad =
      !colors.includes(m.color) ||
      !Number.isInteger(m.lesson) ||
      m.lesson < 0 ||
      m.lesson > 12 ||
      (m.color === 'red' && m.day == null) ||
      (m.day != null && (m.day < startsOn || m.day > endsOn)) ||
      !keys.has(keyOf(m))
    if (bad) throw new PgError('a mark is outside the week, of another color, or of an unknown student', '22023')
  }
  for (const g of otherGroups) {
    if (!Number.isInteger(g.lesson) || g.lesson < 0 || g.lesson > 12 || !g.day || g.day < startsOn || g.day > endsOn || !keys.has(keyOf(g))) {
      throw new PgError("another group's lesson is outside the week or of an unknown student", '22023')
    }
  }

  const inClass = db.students.filter((r) => r.class_id === classId)
  const byName = (name: string) =>
    inClass.filter((r) => r.full_name.trim() === name.trim()).sort((a, b) => Number(a.national_id === null) - Number(b.national_id === null))[0]
  const studentId = new Map<string, string>()
  for (const s of students) {
    let row = s.national_id ? inClass.find((r) => r.national_id === s.national_id) : byName(s.full_name)
    // A student first known by name only gets their ID when a file has it.
    if (!row && s.national_id) {
      row = inClass.find((r) => r.national_id === null && r.full_name.trim() === s.full_name.trim())
      if (row) row.national_id = s.national_id
    }
    if (row) {
      if (s.national_id) row.full_name = s.full_name.trim()
    } else {
      row = { id: uuid(), class_id: classId, national_id: s.national_id ?? null, full_name: s.full_name.trim(), created_at: new Date().toISOString() }
      db.students.push(row)
      inClass.push(row)
    }
    studentId.set(keyOf(s), row.id)
  }

  let week = db.weeks.find((w) => w.class_id === classId && w.starts_on === startsOn)
  if (week) Object.assign(week, { imported_at: new Date().toISOString(), imported_by: currentUserId() })
  else {
    week = { id: uuid(), class_id: classId, starts_on: startsOn, ends_on: endsOn, imported_at: new Date().toISOString(), imported_by: currentUserId() }
    db.weeks.push(week)
  }
  const weekId = week.id as string

  for (const id of studentId.values()) {
    if (!db.week_students.some((r) => r.week_id === weekId && r.student_id === id)) {
      db.week_students.push({ week_id: weekId, class_id: classId, student_id: id })
    }
  }

  // Only the days this upload covers are replaced (its marks' days and the
  // picked ones), only for its colors and only file marks: earlier days stay,
  // and a lesson the teacher marked in the app keeps the app's mark.
  const days = new Set([...extraDays, ...marks.flatMap((m) => (m.day ? [m.day] : []))])
  const undated = marks.some((m) => m.day == null)
  db.marks = db.marks.filter(
    (m) =>
      !(m.week_id === weekId && colors.includes(m.color) && m.source !== 'app' && (days.has(m.day) || (m.day == null && undated))),
  )
  const appSlots = new Set(
    db.marks.filter((m) => m.week_id === weekId && m.source === 'app').map((m) => `${m.student_id}|${m.day}|${m.lesson}`),
  )
  const seen = new Set<string>()
  for (const m of marks) {
    const sid = studentId.get(keyOf(m))!
    const key = `${sid}|${m.color}|${m.day}|${m.lesson}`
    if (seen.has(key) || appSlots.has(`${sid}|${m.day ?? null}|${m.lesson}`)) continue
    seen.add(key)
    db.marks.push({ week_id: weekId, class_id: classId, student_id: sid, color: m.color, day: m.day ?? null, lesson: m.lesson, source: 'file' })
  }

  // Another group's lessons: replaced for the covered days, like the marks.
  for (const g of otherGroups) days.add(g.day)
  db.other_group_lessons = db.other_group_lessons.filter((g) => !(g.week_id === weekId && days.has(g.day)))
  const groupSeen = new Set<string>()
  for (const g of otherGroups) {
    const sid = studentId.get(keyOf(g))!
    const key = `${sid}|${g.day}|${g.lesson}`
    if (groupSeen.has(key)) continue
    groupSeen.add(key)
    db.other_group_lessons.push({ week_id: weekId, class_id: classId, student_id: sid, day: g.day, lesson: g.lesson })
  }
  return weekId
}

/** ensure_week: the id of the week holding this day, created (with the latest roster) when asked. */
function ensureWeek(classId: string, day: string, create: boolean): string | null {
  if (!isClassTeacher(classId)) throw new PgError('not a teacher of this class', '42501')
  const startsOn = weekStart(day)
  const found = db.weeks.find((w) => w.class_id === classId && w.starts_on === startsOn)
  if (found || !create) return (found?.id as string | undefined) ?? null
  const week = { id: uuid(), class_id: classId, starts_on: startsOn, ends_on: addDays(startsOn, 6), imported_at: new Date().toISOString(), imported_by: currentUserId() }
  // The roster of the latest earlier week, or else the nearest later one.
  const others = db.weeks.filter((w) => w.class_id === classId)
  const distance = (w: (typeof others)[number]) => Math.abs(Date.parse(w.starts_on) - Date.parse(startsOn))
  const from = [...others].sort((a, b) => Number(a.starts_on > startsOn) - Number(b.starts_on > startsOn) || distance(a) - distance(b))[0]
  db.weeks.push(week)
  if (from) {
    for (const r of db.week_students.filter((r) => r.week_id === from.id)) {
      db.week_students.push({ week_id: week.id, class_id: classId, student_id: r.student_id })
    }
  }
  return week.id
}

/** set_mark: one color for one student in one lesson on one day; null clears it. */
export function setMark(args: Record<string, unknown>): null {
  const classId = args.p_class_id as string
  const studentId = args.p_student_id as string
  const day = args.p_day as string | null
  const lesson = args.p_lesson as number | null
  const color = (args.p_color ?? null) as string | null

  if (!isClassTeacher(classId)) throw new PgError('not a teacher of this class', '42501')
  if (!day || lesson == null || !Number.isInteger(lesson) || lesson < 0 || lesson > 12) {
    throw new PgError('a mark needs a day and a lesson between 0 and 12', '22023')
  }
  if (color !== null && !['green', 'yellow', 'red'].includes(color)) throw new PgError('unknown color', '22023')
  if (!db.students.some((s) => s.id === studentId && s.class_id === classId)) throw new PgError('unknown student', '22023')

  const weekId = ensureWeek(classId, day, color !== null)
  if (!weekId) return null
  if (!db.week_students.some((r) => r.week_id === weekId && r.student_id === studentId)) {
    db.week_students.push({ week_id: weekId, class_id: classId, student_id: studentId })
  }
  db.marks = db.marks.filter((m) => !(m.week_id === weekId && m.student_id === studentId && m.day === day && m.lesson === lesson))
  if (color !== null) db.marks.push({ week_id: weekId, class_id: classId, student_id: studentId, color, day, lesson, source: 'app' })
  return null
}

/** set_day_color: the teacher's color for a student's day; null goes back to the automatic one. */
export function setDayColor(args: Record<string, unknown>): null {
  const classId = args.p_class_id as string
  const studentId = args.p_student_id as string
  const day = args.p_day as string | null
  const color = (args.p_color ?? null) as string | null

  if (!isClassTeacher(classId)) throw new PgError('not a teacher of this class', '42501')
  if (!day) throw new PgError('a day color needs a day', '22023')
  if (color !== null && !['green', 'yellow', 'red'].includes(color)) throw new PgError('unknown color', '22023')
  if (!db.students.some((s) => s.id === studentId && s.class_id === classId)) throw new PgError('unknown student', '22023')

  db.day_colors = db.day_colors.filter((r) => !(r.student_id === studentId && r.day === day))
  if (color === null) return null
  const weekId = ensureWeek(classId, day, true)!
  if (!db.week_students.some((r) => r.week_id === weekId && r.student_id === studentId)) {
    db.week_students.push({ week_id: weekId, class_id: classId, student_id: studentId })
  }
  db.day_colors.push({ week_id: weekId, class_id: classId, student_id: studentId, day, color, set_by: currentUserId(), updated_at: new Date().toISOString() })
  return null
}

/** public.student_absences(): lessons missed per day, over the weeks the student was on the class list. */
export function studentAbsences(args: Record<string, unknown>): { day: string; lessons: number }[] {
  const classId = args.p_class_id as string
  const studentId = args.p_student_id as string
  if (!isClassTeacher(classId)) return []
  const weeks = new Set(db.week_students.filter((r) => r.class_id === classId && r.student_id === studentId).map((r) => r.week_id))
  const marks = db.marks.filter((m) => m.class_id === classId && weeks.has(m.week_id))
  const groups = db.other_group_lessons.filter((g) => g.class_id === classId && g.student_id === studentId)
  const missed = absences(marks as { student_id: string; day: string | null; lesson: number; week_id: string }[], groups as OtherGroupRow[])
  const days = [...new Set(marks.flatMap((m) => (m.day ? [m.day as string] : [])))].sort()
  return days.map((day) => ({ day, lessons: missed.on(studentId, day).length })).filter((r) => r.lessons > 0)
}

/** public.is_admin() */
export function isAdmin(): boolean {
  return db.app_admins.some((a) => a.user_id === currentUserId())
}

function managersOnly() {
  if (!isAdmin()) throw new PgError('managers only', '42501')
}

/** public.add_class_teacher(): the class by name, created if new. */
export function addClassTeacher(userId: string, className: string): string {
  const name = className.trim()
  if (name.length < 1 || name.length > 40) throw new PgError('class name must be 1 to 40 characters', '22023')
  if (!db.users.some((u) => u.id === userId)) throw new PgError('no such user', 'P0002')
  let cls = db.classes.find((c) => c.name.trim() === name)
  if (!cls) {
    cls = { id: uuid(), name, created_at: new Date().toISOString() }
    db.classes.push(cls)
    db.class_settings.push({ class_id: cls.id, ...DEFAULT_SETTINGS })
  }
  if (!db.class_teachers.some((t) => t.class_id === cls.id && t.user_id === userId)) {
    db.class_teachers.push({ class_id: cls.id, user_id: userId })
  }
  return cls.id
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'he')

export function adminListUsers() {
  managersOnly()
  return db.users
    .map((u) => ({
      user_id: u.id,
      username: u.username,
      is_admin: db.app_admins.some((a) => a.user_id === u.id),
      last_sign_in_at: u.last_sign_in_at,
      classes: db.class_teachers
        .filter((t) => t.user_id === u.id)
        .map((t) => db.classes.find((c) => c.id === t.class_id))
        .filter(Boolean)
        .map((c) => ({ id: c!.id, name: c!.name }))
        .sort(byName),
    }))
    .sort((a, b) => a.username.localeCompare(b.username, 'he'))
}

export function adminListClasses() {
  managersOnly()
  return db.classes.map((c) => ({ id: c.id, name: c.name })).sort(byName)
}

export const RPCS: Record<string, (args: Record<string, unknown>) => unknown> = {
  student_absences: studentAbsences,
  is_admin: isAdmin,
  admin_list_users: adminListUsers,
  admin_list_classes: adminListClasses,
  admin_grant_class: (args) => {
    managersOnly()
    return addClassTeacher(args.p_user_id as string, args.p_class_name as string)
  },
  admin_revoke_class: (args) => {
    managersOnly()
    db.class_teachers = db.class_teachers.filter((t) => !(t.user_id === args.p_user_id && t.class_id === args.p_class_id))
    return null
  },
  import_week: importWeek,
  set_mark: setMark,
  set_day_color: setDayColor,
}
