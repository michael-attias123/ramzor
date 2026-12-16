import { queryOptions } from '@tanstack/react-query'
import * as api from './api'

/**
 * Every query of a class: its key and the function that fills it, together.
 * Keys are built only here (lint enforces it), so one key always holds one
 * shape of data. When a query starts returning something else, give it a new
 * key: a key once shared by an array and an object blanked the marking page.
 */
const of = (classId: string) => ['class', classId] as const

export const classQueries = {
  /** Every query of the class, for invalidating after a write. */
  all: of,
  settings: (classId: string) =>
    queryOptions({ queryKey: [...of(classId), 'thresholds'], queryFn: () => api.fetchSettings(classId) }),
  dayColors: (classId: string, weekId: string | undefined) =>
    queryOptions({
      queryKey: [...of(classId), 'day-colors', weekId ?? ''],
      queryFn: () => api.fetchDayColors(classId, weekId!),
      enabled: !!weekId,
    }),
  weeks: (classId: string) => queryOptions({ queryKey: [...of(classId), 'weeks'], queryFn: () => api.fetchWeeks(classId) }),
  students: (classId: string) => queryOptions({ queryKey: [...of(classId), 'students'], queryFn: () => api.fetchStudents(classId) }),
  /** The colors alone, an array (the marking page). */
  marks: (classId: string, weekIds: string[]) =>
    queryOptions({
      queryKey: [...of(classId), 'marks', ...weekIds],
      queryFn: () => api.fetchMarks(classId, weekIds),
      enabled: weekIds.length > 0,
    }),
  /** Colors and explicit absences apart, an object (the class view, the day report). */
  savedMarks: (classId: string, weekIds: string[]) =>
    queryOptions({
      queryKey: [...of(classId), 'saved-marks', ...weekIds],
      queryFn: async () => api.splitMarks(await api.fetchSavedMarks(classId, weekIds)),
      enabled: weekIds.length > 0,
    }),
  roster: (classId: string, weekIds: string[]) =>
    queryOptions({
      queryKey: [...of(classId), 'roster', ...weekIds],
      queryFn: () => api.fetchRoster(classId, weekIds),
      enabled: weekIds.length > 0,
    }),
  otherGroups: (classId: string, weekIds: string[]) =>
    queryOptions({
      queryKey: [...of(classId), 'other-groups', ...weekIds],
      queryFn: () => api.fetchOtherGroups(classId, weekIds),
      enabled: weekIds.length > 0,
    }),
  lessonPlan: (classId: string, weekday: number) =>
    queryOptions({ queryKey: [...of(classId), 'lesson-plan', weekday], queryFn: () => api.fetchLessonPlan(classId, weekday) }),
  studentHistory: (classId: string, studentId: string) =>
    queryOptions({
      queryKey: [...of(classId), 'student', studentId, 'history'],
      queryFn: async () => {
        const [marks, roster] = await Promise.all([api.fetchStudentMarks(classId, studentId), api.fetchStudentRoster(classId, studentId)])
        return { marks, weekIds: new Set(roster.map((r) => r.week_id)) }
      },
    }),
  studentAbsences: (classId: string, studentId: string) =>
    queryOptions({ queryKey: [...of(classId), 'student', studentId, 'absences'], queryFn: () => api.fetchStudentAbsences(classId, studentId) }),
  latestBatch: (classId: string) =>
    queryOptions({ queryKey: [...of(classId), 'latest-batch'], queryFn: () => api.fetchLatestBatch(classId) }),
}

/** The signed-in user's own: their classes and what they may do. */
export const accountQueries = {
  /** Every user's classes, for invalidating after a manager changes them. */
  allClasses: ['my-classes'] as const,
  /** Every user's access, for invalidating after a manager changes a role or a class. */
  allAccess: ['my-access'] as const,
  classes: (userId: string | undefined, enabled: boolean) =>
    queryOptions({ queryKey: ['my-classes', userId], queryFn: api.fetchMyClasses, enabled }),
  /** Their school role, whether they manage, and the classes they teach (my_access). */
  access: (userId: string | undefined, enabled: boolean) =>
    queryOptions({ queryKey: ['my-access', userId], queryFn: api.fetchAccess, enabled }),
}
