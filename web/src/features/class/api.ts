import { supabase, unwrap } from '@/lib/supabase'
import type { Thresholds } from '@/lib/status'
import type { Color, ParsedWeek } from '@/import/types'

export interface ClassRow {
  id: string
  name: string
}
export interface WeekRow {
  id: string
  starts_on: string
  ends_on: string
  imported_at: string
}
/** national_id is never selected: the UI has no use for it. */
export interface StudentRow {
  id: string
  full_name: string
}
export interface MarkRow {
  week_id: string
  student_id: string
  color: Color
  day: string | null
  lesson: number
}
export interface RosterRow {
  week_id: string
  student_id: string
}

export async function fetchMyClass(): Promise<ClassRow | null> {
  const rows = unwrap(await supabase.from('classes').select('id, name').order('name').limit(1)) as ClassRow[]
  return rows[0] ?? null
}

export async function fetchThresholds(classId: string): Promise<Thresholds | null> {
  const rows = unwrap(
    await supabase.from('class_settings').select('red_min_red, yellow_min_red, yellow_min_yellow').eq('class_id', classId),
  ) as Thresholds[]
  return rows[0] ?? null
}

export async function saveThresholds(classId: string, t: Thresholds) {
  unwrap(await supabase.from('class_settings').upsert({ class_id: classId, ...t, updated_at: new Date().toISOString() }))
}

export async function fetchWeeks(classId: string): Promise<WeekRow[]> {
  return unwrap(
    await supabase.from('weeks').select('id, starts_on, ends_on, imported_at').eq('class_id', classId).order('starts_on', { ascending: false }),
  ) as WeekRow[]
}

export async function fetchStudents(classId: string): Promise<StudentRow[]> {
  return unwrap(await supabase.from('students').select('id, full_name').eq('class_id', classId).order('full_name')) as StudentRow[]
}

export async function fetchMarks(classId: string, weekIds: string[]): Promise<MarkRow[]> {
  if (weekIds.length === 0) return []
  return unwrap(
    await supabase.from('marks').select('week_id, student_id, color, day, lesson').eq('class_id', classId).in('week_id', weekIds),
  ) as MarkRow[]
}

export async function fetchStudentMarks(classId: string, studentId: string): Promise<MarkRow[]> {
  return unwrap(
    await supabase.from('marks').select('week_id, student_id, color, day, lesson').eq('class_id', classId).eq('student_id', studentId),
  ) as MarkRow[]
}

export async function fetchRoster(classId: string, weekIds: string[]): Promise<RosterRow[]> {
  if (weekIds.length === 0) return []
  return unwrap(
    await supabase.from('week_students').select('week_id, student_id').eq('class_id', classId).in('week_id', weekIds),
  ) as RosterRow[]
}

export async function fetchStudentRoster(classId: string, studentId: string): Promise<RosterRow[]> {
  return unwrap(
    await supabase.from('week_students').select('week_id, student_id').eq('class_id', classId).eq('student_id', studentId),
  ) as RosterRow[]
}

export async function importWeek(classId: string, week: ParsedWeek): Promise<string> {
  return unwrap(
    await supabase.rpc('import_week', {
      p_class_id: classId,
      p_starts_on: week.startsOn,
      p_ends_on: week.endsOn,
      p_colors: week.colors,
      p_students: week.students.map((s) => ({ national_id: s.nationalId, full_name: s.fullName })),
      p_marks: week.marks.map((m) => ({ national_id: m.nationalId, color: m.color, day: m.day, lesson: m.lesson })),
    }),
  ) as string
}

/** One color for one student in one lesson on one day (null clears it). Creates the week if it was never uploaded. */
export async function setMark(classId: string, mark: SetMark) {
  unwrap(
    await supabase.rpc('set_mark', {
      p_class_id: classId,
      p_student_id: mark.studentId,
      p_day: mark.day,
      p_lesson: mark.lesson,
      p_color: mark.color,
    }),
  )
}
export interface SetMark {
  studentId: string
  day: string
  lesson: number
  color: Color | null
}

export async function deleteWeek(weekId: string) {
  unwrap(await supabase.from('weeks').delete().eq('id', weekId))
}
