import { supabase, unwrap } from '@/lib/supabase'
import { DEFAULT_DAY_RULE, DEFAULT_THRESHOLDS, type Settings, type Thresholds } from '@/lib/status'
import type { Color, ParsedWeek } from '@/import/types'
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
export interface MarkRow {
  week_id: string
  student_id: string
  color: Color
  day: string | null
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

/** Whether the signed-in user is a manager (public.app_admins). */
export async function fetchIsAdmin(): Promise<boolean> {
  return Boolean(unwrap(await supabase.rpc('is_admin')))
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

export async function fetchMarks(classId: string, weekIds: string[]): Promise<MarkRow[]> {
  if (weekIds.length === 0) return []
  return allPages<MarkRow>((from, to) =>
    supabase.from('marks').select('week_id, student_id, color, day, lesson').eq('class_id', classId).in('week_id', weekIds).order('id').range(from, to),
  )
}

export async function fetchStudentMarks(classId: string, studentId: string): Promise<MarkRow[]> {
  return allPages<MarkRow>((from, to) =>
    supabase.from('marks').select('week_id, student_id, color, day, lesson').eq('class_id', classId).eq('student_id', studentId).order('id').range(from, to),
  )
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

export async function importWeek(classId: string, week: ParsedWeek): Promise<string> {
  return unwrap(
    await supabase.rpc('import_week', {
      p_class_id: classId,
      p_starts_on: week.startsOn,
      p_ends_on: week.endsOn,
      p_colors: week.colors,
      p_students: week.students.map((s) => ({ national_id: s.nationalId, full_name: s.fullName })),
      // Without an ID (a "ריכוז התנהגות" file) a mark names its student.
      p_marks: week.marks.map((m) => ({
        national_id: m.nationalId,
        ...(m.nationalId ? {} : { full_name: m.fullName }),
        color: m.color,
        day: m.day,
        lesson: m.lesson,
      })),
      // Days to clear even with no marks in the upload; the days of its marks are cleared anyway.
      p_days: week.coverDays ?? [],
      // Lessons of another group (parallel groups of different lengths): not absences.
      p_other_groups: (week.otherGroups ?? []).map((g) => ({
        national_id: g.nationalId,
        ...(g.nationalId ? {} : { full_name: g.fullName }),
        day: g.day,
        lesson: g.lesson,
      })),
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
