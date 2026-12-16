// TypeScript port of import_week, apply_import, delete_day, undo_batch,
// match_students and set_mark (supabase/migrations/) for the demo build. Keep the guards and behaviour in step with the SQL.
import { addDays, weekday, weekStart } from '@/lib/dates'
import { absences, type OtherGroupRow } from '@/lib/absence'
import { canViewSchool, isClassTeacher } from './client'
import { currentUserId, db, nextId, uuid, type Row } from './store'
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
    // A lesson that already holds a color keeps it (the unique index).
    if (m.day != null && db.marks.some((x) => x.week_id === weekId && x.student_id === sid && x.day === m.day && x.lesson === m.lesson && x.color !== 'absent')) continue
    db.marks.push({ id: nextId('marks'), week_id: weekId, class_id: classId, student_id: sid, color: m.color, day: m.day ?? null, lesson: m.lesson, source: 'file' })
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
  // An explicit absence in the lesson stays: only its color changes.
  const here = (m: Row) => m.week_id === weekId && m.student_id === studentId && m.day === day && m.lesson === lesson && m.color !== 'absent'
  // A new color keeps the lesson's subject, teacher and topic.
  const old = db.marks.find(here)
  db.marks = db.marks.filter((m) => !here(m))
  if (color !== null) {
    db.marks.push({
      id: nextId('marks'), week_id: weekId, class_id: classId, student_id: studentId, color, day, lesson, source: 'app',
      subject: old?.subject ?? null, teacher_name: old?.teacher_name ?? null, topic: old?.topic ?? null,
    })
  }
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
  // Security invoker: a teacher of the class, or a school role, reads it.
  if (!isClassTeacher(classId) && !canViewSchool()) return []
  const weeks = new Set(db.week_students.filter((r) => r.class_id === classId && r.student_id === studentId).map((r) => r.week_id))
  const rows = db.marks.filter((m) => m.class_id === classId && weeks.has(m.week_id))
  const marks = rows.filter((m) => m.color !== 'absent')
  const explicit = rows.filter((m) => m.color === 'absent')
  const groups = db.other_group_lessons.filter((g) => g.class_id === classId && g.student_id === studentId)
  type M = { student_id: string; day: string | null; lesson: number; week_id: string }
  const missed = absences(marks as M[], groups as OtherGroupRow[], explicit as M[])
  const days = [...new Set(rows.flatMap((m) => (m.day ? [m.day as string] : [])))].sort()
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
      role: db.school_roles.find((r) => r.user_id === u.id)?.role ?? null,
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

const KINDS = ['green', 'yellow', 'red', 'absent']
const DETAILS = ['subject', 'teacher_name', 'topic', 'justification', 'note'] as const
const sundayOf = (day: string) => weekStart(day)
type Json = Record<string, unknown>
const str = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null)

/** public.match_students(): which saved student each file student is, without handing out IDs. */
export function matchStudents(args: Record<string, unknown>) {
  const classId = args.p_class_id as string
  if (!isClassTeacher(classId)) throw new PgError('not a teacher of this class', '42501')
  const list = args.p_students as StudentIn[]
  if (!Array.isArray(list)) throw new PgError('students must be an array', '22023')
  const inClass = db.students.filter((r) => r.class_id === classId)
  return list.flatMap((s, idx) => {
    const name = s.full_name.trim()
    const found = s.national_id
      ? (inClass.find((r) => r.national_id === s.national_id) ?? inClass.find((r) => r.national_id === null && r.full_name.trim() === name))
      : inClass.filter((r) => r.full_name.trim() === name).sort((a, b) => Number(a.national_id === null) - Number(b.national_id === null))[0]
    return found ? [{ idx, student_id: found.id, full_name: found.full_name }] : []
  })
}

function logRow(batch: number, classId: string, op: string, tbl: string, row: Row) {
  db.mark_batch_rows.push({ id: nextId('mark_batch_rows'), batch_id: batch, class_id: classId, op, tbl, row: structuredClone(row) })
}

function newBatch(classId: string, kind: string, summary: Json): number {
  const id = nextId('mark_batches')
  db.mark_batches.push({ id, class_id: classId, kind, summary, created_by: currentUserId(), created_at: new Date().toISOString(), undone_at: null })
  return id
}

/** public.apply_import(): adds, replaces and removes exactly what is listed; 40001 if anything moved. */
export function applyImport(args: Record<string, unknown>): number {
  const classId = args.p_class_id as string
  const students = (args.p_students ?? []) as StudentIn[]
  const weeks = (args.p_weeks ?? []) as string[]
  const add = (args.p_add ?? []) as Json[]
  const replace = (args.p_replace ?? []) as Json[]
  const remove = (args.p_remove ?? []) as Json[]
  const names = (args.p_names ?? []) as StudentIn[]
  const groups = (args.p_other_groups ?? []) as { national_id: string | null; full_name?: string; day: string; lesson: number }[]
  const groupDays = (args.p_other_days ?? []) as string[]

  if (!isClassTeacher(classId)) throw new PgError('not a teacher of this class', '42501')
  if (![students, add, replace, remove, names, groups].every(Array.isArray)) throw new PgError('students and marks must be arrays', '22023')
  if (students.some((s) => !s.full_name?.trim())) throw new PgError('a student has no name', '22023')
  if (weeks.some((w) => !w || weekday(w) !== 0)) throw new PgError('a week starts on Sunday', '22023')
  const keyOf = (r: { national_id?: unknown; full_name?: unknown }) => (r.national_id as string | null) ?? `name:${String(r.full_name ?? '').trim()}`
  const keys = new Set(students.map(keyOf))
  for (const m of add) {
    const lesson = m.lesson as number
    const day = (m.day ?? null) as string | null
    const wk = day ? sundayOf(day) : (m.week as string | undefined)
    const bad =
      !KINDS.includes(m.color as string) ||
      !Number.isInteger(lesson) || lesson < 0 || lesson > 12 ||
      ((m.color === 'red' || m.color === 'absent') && !day) ||
      !wk || !weeks.includes(wk) ||
      !keys.has(keyOf(m))
    if (bad) throw new PgError("a mark is outside the upload's weeks, of an unknown kind, or of an unknown student", '22023')
  }
  for (const r of replace) {
    if (!KINDS.includes(r.color as string) || (r.color === 'absent') !== (r.expect === 'absent')) {
      throw new PgError('a replacement must stay a color, or stay an absence', '22023')
    }
  }
  for (const g of groups) {
    if (!Number.isInteger(g.lesson) || g.lesson < 0 || g.lesson > 12 || !groupDays.includes(g.day)) {
      throw new PgError("another group's lesson is outside the days given", '22023')
    }
  }
  const listed = [...replace, ...remove]
  if (new Set(listed.map((x) => x.id)).size !== listed.length) throw new PgError('a row is listed twice', '22023')
  for (const x of listed) {
    if (!db.marks.some((m) => m.id === x.id && m.class_id === classId && m.color === x.expect)) {
      throw new PgError('the saved marks changed since the preview', '40001')
    }
  }
  // Adds must find their lesson free once the listed rows are gone (checked before anything changes).
  const leaving = new Set(listed.map((x) => x.id))
  const slotTaken = (sid: string, weekId: string, day: string | null, lesson: number, color: string) =>
    db.marks.some(
      (m) =>
        !leaving.has(m.id) && m.week_id === weekId && m.student_id === sid && m.lesson === lesson &&
        (day ? m.day === day && (m.color === 'absent') === (color === 'absent') : m.day === null && m.color === color),
    )

  const batch = newBatch(classId, 'upload', (args.p_summary ?? {}) as Json)
  const inClass = () => db.students.filter((r) => r.class_id === classId)
  const byName = (name: string) =>
    inClass().filter((r) => r.full_name.trim() === name.trim()).sort((a, b) => Number(a.national_id === null) - Number(b.national_id === null))[0]

  // Students: new ones created; a name-only one gets the ID; names change only when listed.
  const studentId = new Map<string, string>()
  for (const s of students) {
    let row = s.national_id ? inClass().find((r) => r.national_id === s.national_id) : byName(s.full_name)
    if (!row && s.national_id) {
      row = inClass().find((r) => r.national_id === null && r.full_name.trim() === s.full_name.trim())
      if (row) row.national_id = s.national_id
    }
    if (!row) {
      row = { id: uuid(), class_id: classId, national_id: s.national_id ?? null, full_name: s.full_name.trim(), created_at: new Date().toISOString() }
      db.students.push(row)
    }
    studentId.set(keyOf(s), row.id)
  }
  for (const n of names) {
    const row = inClass().find((r) => n.national_id && r.national_id === n.national_id)
    if (row && n.full_name?.trim() && row.full_name !== n.full_name.trim()) {
      logRow(batch, classId, 'rename', 'students', { id: row.id, full_name: row.full_name })
      row.full_name = n.full_name.trim()
    }
  }

  const weekIds = new Map<string, string>()
  for (const wk of weeks) {
    let id = ensureWeek(classId, wk, false)
    if (!id) {
      id = ensureWeek(classId, wk, true)!
      logRow(batch, classId, 'insert', 'weeks', { id })
    } else {
      Object.assign(db.weeks.find((w) => w.id === id)!, { imported_at: new Date().toISOString(), imported_by: currentUserId() })
    }
    weekIds.set(wk, id)
    for (const sid of studentId.values()) {
      if (!db.week_students.some((r) => r.week_id === id && r.student_id === sid)) db.week_students.push({ week_id: id, class_id: classId, student_id: sid })
    }
  }

  const toAdd = add.map((m) => {
    const day = (m.day ?? null) as string | null
    return { m, sid: studentId.get(keyOf(m))!, weekId: weekIds.get(day ? sundayOf(day) : (m.week as string))!, day }
  })
  const seen = new Set<string>()
  const unique = toAdd.filter(({ m, sid, day }) => {
    const k = `${sid}|${m.color}|${day}|${m.week ?? ''}|${m.lesson}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
  const addSlots = new Set<string>()
  for (const { m, sid, weekId, day } of unique) {
    const slot = day ? `${sid}|${day}|${m.lesson}|${m.color === 'absent'}` : `${sid}|${weekId}|${m.lesson}|${m.color}`
    if (slotTaken(sid, weekId, day, m.lesson as number, m.color as string) || addSlots.has(slot)) {
      // Undo what this call did so far: the demo has no transactions.
      undoRows(batch)
      db.mark_batches = db.mark_batches.filter((b) => b.id !== batch)
      throw new PgError('a lesson to add was saved since the preview', '40001')
    }
    addSlots.add(slot)
  }

  // Removes, and replaces as a remove plus an insert in the same lesson.
  let next = nextId('marks')
  for (const x of listed) {
    const old = db.marks.find((m) => m.id === x.id)!
    db.marks = db.marks.filter((m) => m.id !== x.id)
    logRow(batch, classId, 'delete', 'marks', old)
    if (!('color' in x)) continue
    const row: Row = { ...old, id: next++, color: x.color, source: x.color === old.color ? old.source : 'file' }
    const fromFile: Record<string, unknown> = { subject: x.subject, teacher_name: x.teacher, topic: x.topic, justification: x.justification, note: x.note }
    for (const k of DETAILS) row[k] = str(fromFile[k]) ?? old[k] ?? null
    db.marks.push(row)
    logRow(batch, classId, 'insert', 'marks', row)
  }
  for (const { m, sid, weekId, day } of unique) {
    const row: Row = {
      id: next++, week_id: weekId, class_id: classId, student_id: sid, color: m.color, day, lesson: m.lesson, source: 'file',
      subject: str(m.subject), teacher_name: str(m.teacher), topic: str(m.topic), justification: str(m.justification), note: str(m.note),
    }
    db.marks.push(row)
    logRow(batch, classId, 'insert', 'marks', row)
  }

  // Another group's lessons: replaced on the days given.
  for (const g of db.other_group_lessons.filter((g) => g.class_id === classId && groupDays.includes(g.day))) logRow(batch, classId, 'delete', 'other_group_lessons', g)
  db.other_group_lessons = db.other_group_lessons.filter((g) => !(g.class_id === classId && groupDays.includes(g.day)))
  for (const g of groups) {
    const sid = studentId.get(keyOf(g))
    const weekId = db.weeks.find((w) => w.class_id === classId && w.starts_on === sundayOf(g.day))?.id
    if (!sid || !weekId || db.other_group_lessons.some((x) => x.student_id === sid && x.day === g.day && x.lesson === g.lesson)) continue
    const row = { week_id: weekId, class_id: classId, student_id: sid, day: g.day, lesson: g.lesson }
    db.other_group_lessons.push(row)
    logRow(batch, classId, 'insert', 'other_group_lessons', row)
  }
  return batch
}

/** public.delete_day(): every mark of one day, and its other-group lessons, as one batch. */
export function deleteDay(args: Record<string, unknown>) {
  const classId = args.p_class_id as string
  const day = args.p_day as string | null
  if (!isClassTeacher(classId)) throw new PgError('not a teacher of this class', '42501')
  if (!day) throw new PgError('a day is needed', '22023')
  const marks = db.marks.filter((m) => m.class_id === classId && m.day === day)
  const counts = {
    day,
    marks: marks.length,
    students: new Set(marks.map((m) => m.student_id)).size,
    red: marks.filter((m) => m.color === 'red').length,
    yellow: marks.filter((m) => m.color === 'yellow').length,
    green: marks.filter((m) => m.color === 'green').length,
    absent: marks.filter((m) => m.color === 'absent').length,
    app: marks.filter((m) => m.source === 'app').length,
  }
  const groups = db.other_group_lessons.filter((g) => g.class_id === classId && g.day === day)
  if (!marks.length && !groups.length) return { ...counts, batch_id: null }
  const batch = newBatch(classId, 'delete_day', counts)
  for (const m of marks) logRow(batch, classId, 'delete', 'marks', m)
  for (const g of groups) logRow(batch, classId, 'delete', 'other_group_lessons', g)
  db.marks = db.marks.filter((m) => !(m.class_id === classId && m.day === day))
  db.other_group_lessons = db.other_group_lessons.filter((g) => !(g.class_id === classId && g.day === day))
  return { ...counts, batch_id: batch }
}

const same = (a: Row, b: Row) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort())

/** Puts a batch's rows back (no checks): what undo_batch does once it has checked. */
function undoRows(batch: number) {
  const rows = db.mark_batch_rows.filter((r) => r.batch_id === batch)
  for (const r of rows.filter((r) => r.op === 'insert')) {
    if (r.tbl === 'marks') db.marks = db.marks.filter((m) => m.id !== r.row.id)
    if (r.tbl === 'other_group_lessons') {
      db.other_group_lessons = db.other_group_lessons.filter((g) => !(g.student_id === r.row.student_id && g.day === r.row.day && g.lesson === r.row.lesson))
    }
  }
  for (const r of rows.filter((r) => r.op === 'delete')) {
    if (r.tbl === 'marks') db.marks.push(structuredClone(r.row))
    if (r.tbl === 'other_group_lessons' && db.weeks.some((w) => w.id === r.row.week_id)) {
      if (!db.other_group_lessons.some((g) => g.student_id === r.row.student_id && g.day === r.row.day && g.lesson === r.row.lesson)) {
        db.other_group_lessons.push(structuredClone(r.row))
      }
    }
  }
  for (const r of rows.filter((r) => r.op === 'rename')) {
    const st = db.students.find((s) => s.id === r.row.id)
    if (st) st.full_name = r.row.full_name
  }
  for (const r of rows.filter((r) => r.op === 'insert' && r.tbl === 'weeks')) {
    const id = r.row.id
    if (!db.marks.some((m) => m.week_id === id) && !db.day_colors.some((d) => d.week_id === id)) {
      db.weeks = db.weeks.filter((w) => w.id !== id)
      db.week_students = db.week_students.filter((w) => w.week_id !== id)
      db.other_group_lessons = db.other_group_lessons.filter((g) => g.week_id !== id)
    }
  }
  db.mark_batch_rows = db.mark_batch_rows.filter((r) => r.batch_id !== batch)
}

/** public.undo_batch(): the class's latest batch, if nothing it touched changed since. */
export function undoBatch(args: Record<string, unknown>) {
  const id = args.p_batch_id as number
  const batch = db.mark_batches.find((b) => b.id === id)
  if (!batch || !isClassTeacher(batch.class_id)) throw new PgError('not a teacher of this class', '42501')
  if (batch.undone_at || db.mark_batches.some((b) => b.class_id === batch.class_id && b.id > id && !b.undone_at)) {
    throw new PgError('only the latest change can be undone', '40001')
  }
  const rows = db.mark_batch_rows.filter((r) => r.batch_id === id)
  for (const r of rows.filter((r) => r.op === 'insert' && r.tbl === 'marks')) {
    const now = db.marks.find((m) => m.id === r.row.id)
    if (!now || !same(now, r.row)) throw new PgError('the marks changed since', '40001')
  }
  const leaving = new Set(rows.filter((r) => r.op === 'insert' && r.tbl === 'marks').map((r) => r.row.id))
  for (const r of rows.filter((r) => r.op === 'delete' && r.tbl === 'marks')) {
    const back = r.row
    const taken = db.marks.some(
      (m) => !leaving.has(m.id) && (m.id === back.id || (back.day && m.week_id === back.week_id && m.student_id === back.student_id && m.day === back.day && m.lesson === back.lesson && (m.color === 'absent') === (back.color === 'absent'))),
    )
    if (taken || !db.weeks.some((w) => w.id === back.week_id)) throw new PgError('a lesson was marked since', '40001')
  }
  // Kept for its record, like the SQL: undo_batch doesn't delete the log.
  const log = rows.map((r) => structuredClone(r))
  undoRows(id)
  db.mark_batch_rows.push(...log)
  batch.undone_at = new Date().toISOString()
  return { batch_id: id }
}

/** public.my_access(): the signed-in user's school role, manager flag and the classes they teach. */
export function myAccess() {
  const me = currentUserId()
  return {
    role: db.school_roles.find((r) => r.user_id === me)?.role ?? null,
    is_admin: isAdmin(),
    teaches: db.class_teachers.filter((t) => t.user_id === me).map((t) => t.class_id),
  }
}

/** public.admin_set_role(): a manager gives a school role, or (null) takes it away. */
export function adminSetRole(args: Record<string, unknown>): null {
  managersOnly()
  const userId = args.p_user_id as string
  const role = (args.p_role ?? null) as string | null
  if (role !== null && role !== 'principal' && role !== 'counselor') throw new PgError('unknown role', '22023')
  if (!db.users.some((u) => u.id === userId)) throw new PgError('no such user', 'P0002')
  db.school_roles = db.school_roles.filter((r) => r.user_id !== userId)
  if (role) db.school_roles.push({ user_id: userId, role, granted_by: currentUserId(), created_at: new Date().toISOString() })
  return null
}

export const RPCS: Record<string, (args: Record<string, unknown>) => unknown> = {
  my_access: myAccess,
  admin_set_role: adminSetRole,
  match_students: matchStudents,
  apply_import: applyImport,
  delete_day: deleteDay,
  undo_batch: undoBatch,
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
