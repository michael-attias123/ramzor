// Absences. A lesson with no mark for a student is an absence (חיסור), counted
// apart from the three colors: it changes no status and no day color.
//
// Which lessons took place is read from the class: a lesson took place on a
// day when anyone in the class got a mark in it. So a lesson nobody was marked
// in (a free period, a day off, a day not filled in yet) is nobody's absence.
// A week whose files gave lessons without a day (older exports) has no
// absences, since who was there each day can't be told. A lesson of another
// group (parallel groups of different lengths: one English group has lessons
// 1–2, the other only lesson 1) is not an absence for that student.
//
// supabase/migrations/*_absences.sql (student_absences) applies the same rule
// on the server, for a student's whole history.

export interface ClassMark {
  student_id: string
  day: string | null
  lesson: number
  week_id?: string
}

/** A lesson the student wasn't part of: another group's (other_group_lessons). */
export interface OtherGroupRow {
  student_id: string
  day: string
  lesson: number
}

export interface Absences {
  /** The lessons that took place on this day, in order. */
  held: (day: string) => number[]
  /** The lessons that took place on this day in which the student has no mark, in order. */
  on: (studentId: string, day: string) => number[]
  /** How many lessons the student missed over all the days given. */
  total: (studentId: string) => number
}

/**
 * Absences from a class's marks (all students, one or more weeks). Pass only
 * students on the week's class list: someone not in the class that week was
 * not absent.
 */
export function absences(classMarks: ClassMark[], otherGroups: OtherGroupRow[] = []): Absences {
  const undatedWeeks = new Set(classMarks.filter((m) => m.day === null).map((m) => m.week_id ?? ''))
  const dated = classMarks.filter((m) => m.day !== null && !undatedWeeks.has(m.week_id ?? '')) as (ClassMark & { day: string })[]

  const heldByDay = new Map<string, Set<number>>()
  const marked = new Set<string>()
  for (const m of dated) {
    if (!heldByDay.has(m.day)) heldByDay.set(m.day, new Set())
    heldByDay.get(m.day)!.add(m.lesson)
    marked.add(`${m.student_id}|${m.day}|${m.lesson}`)
  }

  const elsewhere = new Set(otherGroups.map((g) => `${g.student_id}|${g.day}|${g.lesson}`))

  const held = (day: string) => [...(heldByDay.get(day) ?? [])].sort((a, b) => a - b)
  const on = (studentId: string, day: string) =>
    held(day).filter((l) => !marked.has(`${studentId}|${day}|${l}`) && !elsewhere.has(`${studentId}|${day}|${l}`))
  const total = (studentId: string) => [...heldByDay.keys()].reduce((n, day) => n + on(studentId, day).length, 0)
  return { held, on, total }
}

/** "חיסור בשיעור 3", "חיסור בשיעורים 3, 5", "חיסור בכל השיעורים". */
export function absencePhrase(lessons: number[], held: number[]): string {
  if (lessons.length === 0) return ''
  if (lessons.length === held.length && held.length > 1) return 'חיסור בכל השיעורים'
  return lessons.length === 1 ? `חיסור בשיעור ${lessons[0]}` : `חיסור בשיעורים ${lessons.join(', ')}`
}
