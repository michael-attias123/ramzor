import { useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { DEFAULT_DAY_RULE, DEFAULT_THRESHOLDS, countMarks, emptyCounts, statusOf, trend, type Counts, type Settings, type Status, type Thresholds } from '@/lib/status'
import { useClass } from '@/app/ClassContext'
import type { Color } from '@/import/types'
import { addDays, todayISO, weekStart } from '@/lib/dates'
import { absences, type Absences, type OtherGroupRow } from '@/lib/absence'
import * as api from './api'

export const keys = {
  all: (classId: string) => ['class', classId] as const,
  thresholds: (classId: string) => ['class', classId, 'thresholds'] as const,
  dayColors: (classId: string, weekId: string) => ['class', classId, 'day-colors', weekId] as const,
  weeks: (classId: string) => ['class', classId, 'weeks'] as const,
  students: (classId: string) => ['class', classId, 'students'] as const,
  /** The colors alone (fetchMarks: an array). */
  marks: (classId: string, weekIds: string[]) => ['class', classId, 'marks', ...weekIds] as const,
  /** Colors and explicit absences apart (splitMarks: an object). A key of its own: sharing one with `marks` handed the marking page an object for an array. */
  savedMarks: (classId: string, weekIds: string[]) => ['class', classId, 'saved-marks', ...weekIds] as const,
  roster: (classId: string, weekIds: string[]) => ['class', classId, 'roster', ...weekIds] as const,
  otherGroups: (classId: string, weekIds: string[]) => ['class', classId, 'other-groups', ...weekIds] as const,
  lessonPlan: (classId: string, weekday: number) => ['class', classId, 'lesson-plan', weekday] as const,
  student: (classId: string, studentId: string) => ['class', classId, 'student', studentId] as const,
  latestBatch: (classId: string) => ['class', classId, 'latest-batch'] as const,
}

export function useSettings(): Settings {
  const { id } = useClass()
  const q = useQuery({ queryKey: keys.thresholds(id), queryFn: () => api.fetchSettings(id) })
  return q.data ?? { week: DEFAULT_THRESHOLDS, day: DEFAULT_DAY_RULE }
}

/** The weekly rule. */
export function useThresholds(): Thresholds {
  return useSettings().week
}

/** The daily rule. */
export function useDayRule(): Thresholds {
  return useSettings().day
}

/** The day colors the teacher set by hand in one week, by "studentId|day". */
export function useDayColors(weekId: string | undefined) {
  const { id } = useClass()
  const q = useQuery({
    queryKey: keys.dayColors(id, weekId ?? ''),
    queryFn: () => api.fetchDayColors(id, weekId!),
    enabled: !!weekId,
  })
  const pending = useMutationState({
    filters: { mutationKey: setDayColorKey(id), status: 'pending' },
    select: (m) => m.state.variables as api.SetDayColor,
  })
  const manual = new Map<string, Color | null>((q.data ?? []).map((r) => [`${r.student_id}|${r.day}`, r.color]))
  for (const p of pending) manual.set(`${p.studentId}|${p.day}`, p.color)
  return { manual, isPending: !!weekId && q.isPending, error: q.error }
}

const setDayColorKey = (classId: string) => ['set-day-color', classId] as const

export function useSetDayColor() {
  const { id } = useClass()
  const qc = useQueryClient()
  return useMutation({
    mutationKey: setDayColorKey(id),
    mutationFn: (v: api.SetDayColor) => api.setDayColor(id, v),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.all(id) }),
  })
}

export function useWeeks() {
  const { id } = useClass()
  return useQuery({ queryKey: keys.weeks(id), queryFn: () => api.fetchWeeks(id) })
}

export function useStudents() {
  const { id } = useClass()
  return useQuery({ queryKey: keys.students(id), queryFn: () => api.fetchStudents(id) })
}

/** A week on the switcher: its days, whether or not anything was saved for it. */
export type WeekSpan = Pick<api.WeekRow, 'starts_on' | 'ends_on'>

/**
 * The week in ?week=YYYY-MM-DD, else the latest one uploaded. With thisWeek
 * (the class page), the current week is always on the switcher and is the
 * default, even before anything was saved for it: then `span` is set and
 * `week` is null. `list` holds only the saved weeks; `slots` is the switcher.
 */
export function useSelectedWeek({ thisWeek = false } = {}) {
  const weeks = useWeeks()
  const [params, setParams] = useSearchParams()
  const list = weeks.data ?? []
  const current = weekStart(todayISO())
  const slots: WeekSpan[] =
    thisWeek && list.length && !list.some((w) => w.starts_on === current)
      ? [...list, { starts_on: current, ends_on: addDays(current, 6) }].sort((a, b) => b.starts_on.localeCompare(a.starts_on))
      : list
  const wanted = params.get('week') ?? (thisWeek ? current : null)
  const index = Math.max(0, wanted ? slots.findIndex((w) => w.starts_on === wanted) : 0)
  const span = slots[index] ?? null
  const week = list.find((w) => w.starts_on === span?.starts_on) ?? null
  // The newest saved week before this one (list is newest first).
  const previous = span ? (list.find((w) => w.starts_on < span.starts_on) ?? null) : null
  const select = (startsOn: string) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        next.set('week', startsOn)
        return next
      },
      { replace: true },
    )
  return { weeks, list, slots, span, week, previous, index, select }
}

export interface StudentWeek {
  id: string
  name: string
  counts: Counts
  status: Status
  trend: -1 | 0 | 1
  /** Lessons missed this week (lib/absence.ts). */
  absent: number
}

/** Everyone on this week's roster, with counts, status and the trend against the previous upload. */
export function useClassWeek(weekId: string | undefined, previousId: string | undefined) {
  const { id } = useClass()
  const thresholds = useThresholds()
  const students = useStudents()
  const ids = [weekId, previousId].filter(Boolean) as string[]
  // Colors and explicit absences come together; a status counts only the colors.
  const saved = useQuery({ queryKey: keys.savedMarks(id, ids), queryFn: async () => api.splitMarks(await api.fetchSavedMarks(id, ids)), enabled: ids.length > 0 })
  const marks = { ...saved, data: saved.data?.marks }
  const roster = useQuery({ queryKey: keys.roster(id, ids), queryFn: () => api.fetchRoster(id, ids), enabled: ids.length > 0 })
  const groups = useQuery({ queryKey: keys.otherGroups(id, ids), queryFn: () => api.fetchOtherGroups(id, ids), enabled: ids.length > 0 })

  const loading = students.isPending || (ids.length > 0 && (marks.isPending || roster.isPending || groups.isPending))
  const error = students.error ?? marks.error ?? roster.error ?? groups.error
  if (loading || error || !weekId) {
    return {
      rows: [] as StudentWeek[],
      weekMarks: [] as api.MarkRow[],
      weekAbsent: [] as api.AbsentRow[],
      otherGroups: [] as OtherGroupRow[],
      missed: absences([]),
      previousCounts: null,
      loading,
      error,
      thresholds,
    }
  }

  const names = new Map((students.data ?? []).map((s) => [s.id, s.full_name]))
  const weekMarks = (marks.data ?? []).filter((m) => m.week_id === weekId)
  const now = countMarks(weekMarks)
  const otherGroups = (groups.data ?? []).filter((g) => g.week_id === weekId)
  const weekAbsent = (saved.data?.absent ?? []).filter((a) => a.week_id === weekId)
  const missed: Absences = absences(weekMarks, otherGroups, weekAbsent)
  const before = countMarks((marks.data ?? []).filter((m) => m.week_id === previousId))
  const wasThere = new Set((roster.data ?? []).filter((r) => r.week_id === previousId).map((r) => r.student_id))

  const rows: StudentWeek[] = (roster.data ?? [])
    .filter((r) => r.week_id === weekId)
    .map((r) => {
      const counts = now.get(r.student_id) ?? emptyCounts()
      const status = statusOf(counts, thresholds)
      const prev = wasThere.has(r.student_id) ? statusOf(before.get(r.student_id) ?? emptyCounts(), thresholds) : undefined
      return { id: r.student_id, name: names.get(r.student_id) ?? '', counts, status, trend: trend(status, prev), absent: missed.total(r.student_id) }
    })

  // How many students were in each status the week before, for the KPI change line.
  let previousCounts: Record<Status, number> | null = null
  if (previousId && wasThere.size) {
    previousCounts = { red: 0, yellow: 0, green: 0 }
    for (const sid of wasThere) previousCounts[statusOf(before.get(sid) ?? emptyCounts(), thresholds)]++
  }
  return { rows, weekMarks, weekAbsent, otherGroups, missed, previousCounts, loading, error, thresholds }
}

export function useStudentHistory(studentId: string) {
  const { id } = useClass()
  return useQuery({
    queryKey: keys.student(id, studentId),
    queryFn: async () => {
      const [marks, roster] = await Promise.all([api.fetchStudentMarks(id, studentId), api.fetchStudentRoster(id, studentId)])
      return { marks, weekIds: new Set(roster.map((r) => r.week_id)) }
    },
  })
}

/** The lessons a student missed, per day, over their whole history (for the statistics). */
export function useStudentAbsences(studentId: string) {
  const { id } = useClass()
  return useQuery({ queryKey: [...keys.student(id, studentId), 'absences'], queryFn: () => api.fetchStudentAbsences(id, studentId) })
}

/** Saves an upload as the teacher approved it (apply_import); resolves to the batch id. */
export function useApplyImport() {
  const { id } = useClass()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (plan: api.ImportPlan) => api.applyImport(id, plan),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.all(id) }),
  })
}

/** Deletes every mark of one day (delete_day). */
export function useDeleteDay() {
  const { id } = useClass()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (day: string) => api.deleteDay(id, day),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.all(id) }),
  })
}

/** Undoes the class's latest upload or day delete (undo_batch). */
export function useUndoBatch() {
  const { id } = useClass()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (batchId: number) => api.undoBatch(batchId),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.all(id) }),
  })
}

/** The latest upload or day delete, while it can still be undone. */
export function useLatestBatch() {
  const { id } = useClass()
  return useQuery({ queryKey: keys.latestBatch(id), queryFn: () => api.fetchLatestBatch(id) })
}

export function useDeleteWeek() {
  const { id } = useClass()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (weekId: string) => api.deleteWeek(weekId),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.all(id) }),
  })
}

export function useSaveThresholds() {
  const { id } = useClass()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ kind, rule }: { kind: 'week' | 'day'; rule: Thresholds }) => api.saveThresholds(id, kind, rule),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.thresholds(id) }),
  })
}

/** Marks and roster of one week, for the marking page. */
export function useWeekData(weekId: string | undefined, rosterWeekId: string | undefined) {
  const { id } = useClass()
  const marks = useQuery({
    queryKey: keys.marks(id, weekId ? [weekId] : []),
    queryFn: () => api.fetchMarks(id, weekId ? [weekId] : []),
    enabled: !!weekId,
  })
  const roster = useQuery({
    queryKey: keys.roster(id, rosterWeekId ? [rosterWeekId] : []),
    queryFn: () => api.fetchRoster(id, rosterWeekId ? [rosterWeekId] : []),
    enabled: !!rosterWeekId,
  })
  return { marks, roster }
}

const setMarkKey = (classId: string) => ['set-mark', classId] as const

export function useSetMark() {
  const { id } = useClass()
  const qc = useQueryClient()
  return useMutation({
    mutationKey: setMarkKey(id),
    mutationFn: (m: api.SetMark) => api.setMark(id, m),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.all(id) }),
  })
}

export const slotKey = (studentId: string, day: string, lesson: number) => `${studentId}|${day}|${lesson}`

/**
 * The colors being saved right now, by slot, so a tapped button shows its new
 * state at once and keeps it until the saved marks come back.
 */
export function usePendingMarks(): Map<string, Color | null> {
  const { id } = useClass()
  const pending = useMutationState({
    filters: { mutationKey: setMarkKey(id), status: 'pending' },
    select: (m) => m.state.variables as api.SetMark,
  })
  return new Map(pending.map((m) => [slotKey(m.studentId, m.day, m.lesson), m.color]))
}

/** The one color in a lesson (red first if an export ever gave two). */
export function colorIn(marks: { color: Color }[]): Color | null {
  return marks.find((m) => m.color === 'red')?.color ?? marks.find((m) => m.color === 'yellow')?.color ?? marks[0]?.color ?? null
}

export type View = 'week' | 'day'
const VIEW_KEY = 'ramzor-view'

function storedView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === 'day' ? 'day' : 'week'
  } catch {
    return 'week'
  }
}

/**
 * Weekly or daily, and which day: ?view=day&day=YYYY-MM-DD. The choice of view
 * is remembered on this device (no student data). The day falls back to today
 * when it is in the week, else the last day with marks, else Sunday.
 */
export function useView(startsOn: string | undefined, markedDays: (string | null)[] = []) {
  const [params, setParams] = useSearchParams()
  const view: View = params.get('view') === 'day' ? 'day' : params.get('view') === 'week' ? 'week' : storedView()
  const inWeek = (d: string | null | undefined): d is string => !!d && !!startsOn && d >= startsOn && d <= addDays(startsOn, 6)
  const wanted = params.get('day')
  const today = todayISO()
  const lastMarked = [...markedDays].filter(inWeek).sort().pop()
  const day = inWeek(wanted) ? wanted : inWeek(today) ? today : (lastMarked ?? startsOn ?? today)

  const patch = (changes: Record<string, string>) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        for (const [k, v] of Object.entries(changes)) next.set(k, v)
        return next
      },
      { replace: true },
    )
  const setView = (v: View) => {
    try {
      localStorage.setItem(VIEW_KEY, v)
    } catch {
      // Not remembered; the URL still holds it.
    }
    patch({ view: v })
  }
  return { view, setView, day, setDay: (d: string) => patch({ day: d }) }
}
