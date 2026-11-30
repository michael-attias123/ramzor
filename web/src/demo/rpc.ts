// TypeScript port of supabase/migrations/*_import_week.sql for the demo
// build. Keep the guards and behaviour in step with the SQL.
import { addDays } from '@/lib/dates'
import { isClassTeacher } from './client'
import { currentUserId, db, uuid } from './store'

class PgError extends Error {
  constructor(message: string, public code: string) {
    super(message)
  }
}

interface StudentIn {
  national_id: string
  full_name: string
}
interface MarkIn {
  national_id: string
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

  if (!isClassTeacher(classId)) throw new PgError('not a teacher of this class', '42501')
  if (addDays(startsOn, 6) !== endsOn) throw new PgError('a week runs seven days', '22023')
  if (!colors.length || colors.some((c) => !['green', 'yellow', 'red'].includes(c))) throw new PgError('unknown color', '22023')
  if (!Array.isArray(students) || !students.length || !Array.isArray(marks)) {
    throw new PgError('students and marks must be arrays', '22023')
  }
  const ids = new Set(students.map((s) => s.national_id))
  for (const m of marks) {
    const bad =
      !colors.includes(m.color) ||
      !Number.isInteger(m.lesson) ||
      m.lesson < 0 ||
      m.lesson > 12 ||
      (m.color === 'red') !== (m.day != null) ||
      (m.day != null && (m.day < startsOn || m.day > endsOn)) ||
      !ids.has(m.national_id)
    if (bad) throw new PgError('a mark is outside the week, of another color, or of an unknown student', '22023')
  }

  const studentId = new Map<string, string>()
  for (const s of students) {
    let row = db.students.find((r) => r.class_id === classId && r.national_id === s.national_id)
    if (row) row.full_name = s.full_name.trim()
    else {
      row = { id: uuid(), class_id: classId, national_id: s.national_id, full_name: s.full_name.trim(), created_at: new Date().toISOString() }
      db.students.push(row)
    }
    studentId.set(s.national_id, row.id)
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

  db.marks = db.marks.filter((m) => !(m.week_id === weekId && colors.includes(m.color)))
  const seen = new Set<string>()
  for (const m of marks) {
    const sid = studentId.get(m.national_id)!
    const key = `${sid}|${m.color}|${m.day}|${m.lesson}`
    if (seen.has(key)) continue
    seen.add(key)
    db.marks.push({ week_id: weekId, class_id: classId, student_id: sid, color: m.color, day: m.day ?? null, lesson: m.lesson })
  }
  return weekId
}

export const RPCS: Record<string, (args: Record<string, unknown>) => unknown> = {
  import_week: importWeek,
}
