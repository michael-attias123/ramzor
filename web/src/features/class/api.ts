import { supabase, unwrap } from '@/lib/supabase'
import { DEFAULT_DAY_RULE, DEFAULT_THRESHOLDS, type Settings, type Thresholds } from '@/lib/status'
import { isColor, type Color, type MarkKind } from '@/import/types'
import type { PlanItem } from '@/import/subjects'
import type { OtherGroupRow } from '@/lib/absence'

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
export interface MarkRow extends MarkDetailsRow {
  week_id: string
  student_id: string
  color: Color
  day: string | null
  lesson: number
}
/** What the event-detail export said about a mark (null for other files and the app). */
export interface MarkDetailsRow {
  /** Where the mark came from: a file, or the app. */
  source?: 'file' | 'app'
  subject?: string | null
  teacher_name?: string | null
  topic?: string | null
  justification?: string | null
  note?: string | null
}
/** A saved row as the upload review compares it: a color or an explicit absence. */
export interface SavedMark extends MarkDetailsRow {
  id: number
  week_id: string
  student_id: string
  color: MarkKind
  day: string | null
  lesson: number
  source: 'file' | 'app'
}
/** An explicit absence (from the event-detail export). */
export interface AbsentRow extends MarkDetailsRow {
  week_id: string
  student_id: string
  day: string
  lesson: number
}
/** A day color the teacher set by hand. */
export interface DayColorRow {
  student_id: string
  day: string
  color: Color
}
export interface RosterRow {
  week_id: string
  student_id: string
}

/** The classes the signed-in user can use (RLS: is_class_teacher). */
export async function fetchMyClasses(): Promise<ClassRow[]> {
  return unwrap(await supabase.from('classes').select('id, name').order('name')) as ClassRow[]
}

/** A school-wide role: reads every class of the school, edits none it doesn't teach. */
export type SchoolRole = 'principal' | 'counselor'

export interface Access {
  role: SchoolRole | null
  /** A manager (public.app_admins): manages users, their classes and roles. */
  is_admin: boolean
  /** The classes the user teaches: the ones they can edit. */
  teaches: string[]
}

/** What the signed-in user may do (my_access). */
export async function fetchAccess(): Promise<Access> {
  const a = unwrap(await supabase.rpc('my_access')) as Partial<Access> | null
  return { role: a?.role ?? null, is_admin: Boolean(a?.is_admin), teaches: a?.teaches ?? [] }
}

type SettingsRow = Thresholds & { day_red_min_red: number; day_yellow_min_red: number; day_yellow_min_yellow: number }

/** The weekly rule and the daily rule of the class. */
export async function fetchSettings(classId: string): Promise<Settings> {
  const rows = unwrap(
    await supabase
      .from('class_settings')
      .select('red_min_red, yellow_min_red, yellow_min_yellow, day_red_min_red, day_yellow_min_red, day_yellow_min_yellow')
      .eq('class_id', classId),
  ) as Partial<SettingsRow>[]
  const r = rows[0] ?? {}
  return {
    week: {
      red_min_red: r.red_min_red ?? DEFAULT_THRESHOLDS.red_min_red,
      yellow_min_red: r.yellow_min_red ?? DEFAULT_THRESHOLDS.yellow_min_red,
      yellow_min_yellow: r.yellow_min_yellow ?? DEFAULT_THRESHOLDS.yellow_min_yellow,
    },
    day: {
      red_min_red: r.day_red_min_red ?? DEFAULT_DAY_RULE.red_min_red,
      yellow_min_red: r.day_yellow_min_red ?? DEFAULT_DAY_RULE.yellow_min_red,
      yellow_min_yellow: r.day_yellow_min_yellow ?? DEFAULT_DAY_RULE.yellow_min_yellow,
    },
  }
}

export async function saveThresholds(classId: string, kind: 'week' | 'day', t: Thresholds) {
  const columns =
    kind === 'week'
      ? t
      : { day_red_min_red: t.red_min_red, day_yellow_min_red: t.yellow_min_red, day_yellow_min_yellow: t.yellow_min_yellow }
  unwrap(await supabase.from('class_settings').upsert({ class_id: classId, ...columns, updated_at: new Date().toISOString() }))
}

export async function fetchWeeks(classId: string): Promise<WeekRow[]> {
  return unwrap(
    await supabase.from('weeks').select('id, starts_on, ends_on, imported_at').eq('class_id', classId).order('starts_on', { ascending: false }),
  ) as WeekRow[]
}

export async function fetchStudents(classId: string): Promise<StudentRow[]> {
  return unwrap(await supabase.from('students').select('id, full_name').eq('class_id', classId).order('full_name')) as StudentRow[]
}

// The API returns at most 1000 rows a request (max_rows), and a class's week
// of marks can pass that: about 40 students × 8 lessons × 5 days. A mark cut
// off would read as an absence, so marks are read page by page.
const PAGE = 1000
async function allPages<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const part = unwrap(await page(from, from + PAGE - 1)) ?? []
    rows.push(...part)
    if (part.length < PAGE) return rows
  }
}

const MARK_COLUMNS = 'id, week_id, student_id, color, day, lesson, source, subject, teacher_name, topic, justification, note'

/** Every saved row of these weeks: colors and explicit absences, with their details. */
export async function fetchSavedMarks(classId: string, weekIds: string[]): Promise<SavedMark[]> {
  if (weekIds.length === 0) return []
  return allPages<SavedMark>((from, to) =>
    supabase.from('marks').select(MARK_COLUMNS).eq('class_id', classId).in('week_id', weekIds).order('id').range(from, to),
  )
}

/** Colors and explicit absences apart: a status counts only the colors. */
export function splitMarks(rows: SavedMark[]): { marks: MarkRow[]; absent: AbsentRow[] } {
  const marks: MarkRow[] = []
  const absent: AbsentRow[] = []
  for (const r of rows) {
    if (isColor(r.color)) marks.push(r as MarkRow)
    else if (r.day) absent.push(r as AbsentRow)
  }
  return { marks, absent }
}

export async function fetchMarks(classId: string, weekIds: string[]): Promise<MarkRow[]> {
  return splitMarks(await fetchSavedMarks(classId, weekIds)).marks
}

export async function fetchStudentMarks(classId: string, studentId: string): Promise<MarkRow[]> {
  const rows = await allPages<SavedMark>((from, to) =>
    supabase.from('marks').select(MARK_COLUMNS).eq('class_id', classId).eq('student_id', studentId).order('id').range(from, to),
  )
  return splitMarks(rows).marks
}

/** A student's absences per day over their whole history (student_absences, the rule in lib/absence.ts). */
export async function fetchStudentAbsences(classId: string, studentId: string): Promise<{ day: string; lessons: number }[]> {
  return allPages<{ day: string; lessons: number }>((from, to) =>
    supabase.rpc('student_absences', { p_class_id: classId, p_student_id: studentId }).range(from, to),
  )
}

/** Lessons of another group, per student (other_group_lessons): not absences. */
export async function fetchOtherGroups(classId: string, weekIds: string[]): Promise<(OtherGroupRow & { week_id: string })[]> {
  if (weekIds.length === 0) return []
  return allPages<OtherGroupRow & { week_id: string }>((from, to) =>
    supabase
      .from('other_group_lessons')
      .select('week_id, student_id, day, lesson')
      .eq('class_id', classId)
      .in('week_id', weekIds)
      .order('day')
      .order('student_id')
      .order('lesson')
      .range(from, to),
  )
}

/** The class timetable for a weekday (0 = Sunday): the lesson plan last saved with an upload of that day. */
export async function fetchLessonPlan(classId: string, weekday: number): Promise<PlanItem[] | null> {
  const rows = unwrap(
    await supabase.from('lesson_plans').select('plan').eq('class_id', classId).eq('weekday', weekday),
  ) as { plan: PlanItem[] }[]
  return rows[0]?.plan ?? null
}

export async function saveLessonPlan(classId: string, weekday: number, plan: PlanItem[]) {
  unwrap(await supabase.from('lesson_plans').upsert({ class_id: classId, weekday, plan, updated_at: new Date().toISOString() }))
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

/** Which saved student each of a file's students is (match_students): the client never reads ID numbers. */
export async function matchStudents(classId: string, students: { nationalId: string | null; fullName: string }[]) {
  if (students.length === 0) return [] as { idx: number; student_id: string; full_name: string }[]
  return unwrap(
    await supabase.rpc('match_students', {
      p_class_id: classId,
      p_students: students.map((s) => ({ national_id: s.nationalId, full_name: s.fullName })),
    }),
  ) as { idx: number; student_id: string; full_name: string }[]
}

/** What apply_import takes (import/diff.ts builds it from the teacher's answers). */
export interface ImportPlan {
  students: { national_id: string | null; full_name: string }[]
  weeks: string[]
  add: Record<string, unknown>[]
  replace: Record<string, unknown>[]
  remove: { id: number; expect: MarkKind }[]
  names: { national_id: string; full_name: string }[]
  otherGroups: { national_id: string | null; full_name?: string; day: string; lesson: number }[]
  otherDays: string[]
  summary: Record<string, unknown>
}

/** Saves an upload as the teacher approved it. Returns the batch id (undo_batch). */
export async function applyImport(classId: string, plan: ImportPlan): Promise<number> {
  return unwrap(
    await supabase.rpc('apply_import', {
      p_class_id: classId,
      p_students: plan.students,
      p_weeks: plan.weeks,
      p_add: plan.add,
      p_replace: plan.replace,
      p_remove: plan.remove,
      p_names: plan.names,
      p_other_groups: plan.otherGroups,
      p_other_days: plan.otherDays,
      p_summary: plan.summary,
    }),
  ) as number
}

export interface DayDeleted {
  batch_id: number | null
  day: string
  marks: number
  students: number
  red: number
  yellow: number
  green: number
  absent: number
  app: number
}

/** Every mark of one day, from files and the app, absences too. */
export async function deleteDay(classId: string, day: string): Promise<DayDeleted> {
  return unwrap(await supabase.rpc('delete_day', { p_class_id: classId, p_day: day })) as DayDeleted
}

export async function undoBatch(batchId: number) {
  unwrap(await supabase.rpc('undo_batch', { p_batch_id: batchId }))
}

export interface BatchRow {
  id: number
  kind: 'upload' | 'delete_day'
  summary: Record<string, unknown>
  created_at: string
  undone_at: string | null
}

/** The class's latest upload or day delete, which can be undone while nothing came after it. */
export async function fetchLatestBatch(classId: string): Promise<BatchRow | null> {
  const rows = unwrap(
    await supabase.from('mark_batches').select('id, kind, summary, created_at, undone_at').eq('class_id', classId).order('id', { ascending: false }).limit(1),
  ) as BatchRow[]
  const latest = rows[0]
  return latest && !latest.undone_at ? latest : null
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

export async function fetchDayColors(classId: string, weekId: string): Promise<DayColorRow[]> {
  return unwrap(
    await supabase.from('day_colors').select('student_id, day, color').eq('class_id', classId).eq('week_id', weekId),
  ) as DayColorRow[]
}

/** The teacher's color for a student's day; null goes back to the automatic one. */
export async function setDayColor(classId: string, v: SetDayColor) {
  unwrap(
    await supabase.rpc('set_day_color', { p_class_id: classId, p_student_id: v.studentId, p_day: v.day, p_color: v.color }),
  )
}
export interface SetDayColor {
  studentId: string
  day: string
  color: Color | null
}

export async function deleteWeek(weekId: string) {
  unwrap(await supabase.from('weeks').delete().eq('id', weekId))
}
