// Compares an upload with what is saved, so nothing already there changes
// without the teacher saying so. Pure: the upload, who each file student is
// (match_students) and the saved rows go in; a review comes out, and the
// teacher's answers turn it into the exact lists apply_import takes.
//
// Each student, day and lesson is one of:
// - new: added, no question;
// - the same: nothing to do (details the file adds, such as the subject or a
//   note, are filled in without a question);
// - a different color: a question, keep the saved one or take the file's;
// - saved but not in the file, on a day and of a kind the file speaks for: a
//   question, keep it or delete it (no upload deletes by itself any more);
// - two colors for the lesson inside the file: a question, which one (once:
//   when one of them is already saved, that was the answer).
// A saved no-day mark (old weekly export) that the file dates (same student,
// color and lesson, in that week) gets its day: nothing is lost, no question.
// A student whose name differs from the saved one: a question.
// Every question defaults to what is saved, so saving with no answer changes
// nothing that is there.
import { weekStart } from '@/lib/dates'
import type { ImportPlan, SavedMark } from '@/features/class/api'
import { isColor, studentKey, type Color, type MarkDetails, type MarkKind, type ParsedMark, type ParsedWeek } from './types'

/** A file student, matched to a saved one (or not: a new student). */
export interface Match {
  studentId: string
  fullName: string
}

export interface Slot {
  /** The saved student's id, or "new:<file key>" for a student not saved yet. */
  studentId: string
  name: string
  /** ISO day, or null for an old weekly mark with no day. */
  day: string | null
  /** The week's Sunday. */
  week: string
  lesson: number
}

export interface Addition extends Slot {
  mark: ParsedMark
}

/** Two choices or more for one lesson's color: the saved one (if any) and the file's. */
export interface ColorQuestion extends Slot {
  kind: 'color'
  id: string
  saved: SavedMark | null
  /** The file's colors for the lesson, other than the saved one. */
  options: Color[]
  /** The file's marks by color, for their details. */
  file: Partial<Record<Color, ParsedMark>>
  /** True when the file itself has two colors for the lesson. */
  inFile: boolean
}

/** Saved, on a day and of a kind the file covers, but not in the file. */
export interface MissingQuestion extends Slot {
  kind: 'missing'
  id: string
  saved: SavedMark
}

export interface NameQuestion {
  kind: 'name'
  id: string
  studentId: string
  nationalId: string
  current: string
  file: string
}

export type Question = ColorQuestion | MissingQuestion | NameQuestion
/** 'keep' what is saved; a color from the file; 'delete' a saved mark the file lacks; 'file' for the file's name. */
export type Answer = 'keep' | 'delete' | 'file' | Color

export interface Review {
  added: Addition[]
  /** Saved rows the file only adds details to. */
  details: { saved: SavedMark; mark: ParsedMark }[]
  /** Saved no-day marks the file gives a day to. */
  dated: { saved: SavedMark; add: Addition }[]
  /** Lessons already saved exactly as the file has them. */
  same: number
  questions: Question[]
  /** The days the upload covers, in order. */
  days: string[]
  /** The weeks (Sundays) it is for. */
  weeks: string[]
}

const DETAIL_KEYS: [keyof MarkDetails, keyof SavedMark][] = [
  ['subject', 'subject'],
  ['teacher', 'teacher_name'],
  ['topic', 'topic'],
  ['justification', 'justification'],
  ['note', 'note'],
]
/** True when the file has a detail the saved row lacks or says otherwise. */
const addsDetails = (mark: ParsedMark, saved: SavedMark) => DETAIL_KEYS.some(([k, s]) => !!mark[k] && mark[k] !== (saved[s] ?? undefined))

/** Severity order, for a default when the file alone has two colors. */
const SEVERITY: Color[] = ['red', 'yellow', 'green']

/** The weeks an upload is for. */
export function uploadWeeks(week: ParsedWeek): string[] {
  if (!week.events) return [week.startsOn]
  return [...new Set(week.marks.flatMap((m) => (m.day ? [weekStart(m.day)] : [])))].sort()
}

/** The days an upload covers: the days of its marks, plus days picked for a file with no marks. */
export function coveredDays(week: ParsedWeek): string[] {
  return [...new Set([...(week.coverDays ?? []), ...week.marks.flatMap((m) => (m.day ? [m.day] : []))])].sort()
}

/**
 * @param matches  who each file student is, by studentKey (missing: new)
 * @param saved    every saved row of the upload's weeks
 * @param weekStarts  each saved week id's Sunday
 */
export function diff(week: ParsedWeek, matches: Map<string, Match>, saved: SavedMark[], weekStarts: Map<string, string>): Review {
  const kinds = new Set<MarkKind>(week.kinds ?? week.colors)
  const days = coveredDays(week)
  const covered = new Set(days)
  const weeks = uploadWeeks(week)
  const inWeeks = new Set(weeks)
  // Old weekly exports with no day speak for their color's no-day marks of the week.
  const undatedColors = new Set(week.marks.filter((m) => m.day === null).map((m) => m.color))

  const nameOf = new Map<string, string>()
  const who = (m: { nationalId: string | null; fullName?: string }) => {
    const key = studentKey({ nationalId: m.nationalId, fullName: m.fullName })
    const match = matches.get(key)
    return match?.studentId ?? `new:${key}`
  }
  for (const s of week.students) {
    const key = studentKey(s)
    nameOf.set(matches.get(key)?.studentId ?? `new:${key}`, matches.get(key)?.fullName ?? s.fullName)
  }

  // The file's marks by slot: dated colors share one slot (one color per
  // lesson), an absence has its own, and no-day marks one per color.
  const slotOf = (sid: string, day: string | null, wk: string, lesson: number, kind: MarkKind) =>
    day ? `${sid}|${day}|${lesson}|${kind === 'absent' ? 'a' : 'c'}` : `${sid}|w${wk}|${lesson}|${kind}`
  const fileSlots = new Map<string, { slot: Slot; marks: Partial<Record<MarkKind, ParsedMark>> }>()
  for (const m of week.marks) {
    const sid = who(m)
    const wk = m.day ? weekStart(m.day) : week.startsOn
    const key = slotOf(sid, m.day, wk, m.lesson, m.color)
    const entry = fileSlots.get(key) ?? { slot: { studentId: sid, name: nameOf.get(sid) ?? m.fullName ?? '', day: m.day, week: wk, lesson: m.lesson }, marks: {} }
    // The same event twice: one mark, details merged.
    const before = entry.marks[m.color]
    entry.marks[m.color] = before ? { ...before, ...Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined)) } : m
    fileSlots.set(key, entry)
  }

  const savedSlots = new Map<string, SavedMark>()
  const undatedSaved: SavedMark[] = []
  const datedSaved: SavedMark[] = []
  for (const r of saved) {
    const wk = weekStarts.get(r.week_id)
    if (!wk || !inWeeks.has(wk)) continue
    savedSlots.set(slotOf(r.student_id, r.day, wk, r.lesson, r.color), r)
    if (r.day === null) undatedSaved.push(r)
    else if (isColor(r.color)) datedSaved.push(r)
  }
  // A no-day mark of the file that a saved dated mark already holds (same
  // student, color, lesson and week) is that mark: nothing to add.
  const usedDated = new Set<number>()
  const alreadyDated = (slot: Slot, color: MarkKind) => {
    const r = datedSaved.find((d) => !usedDated.has(d.id) && d.student_id === slot.studentId && d.color === color && d.lesson === slot.lesson && weekStarts.get(d.week_id) === slot.week)
    if (r) usedDated.add(r.id)
    return Boolean(r)
  }

  const review: Review = { added: [], details: [], dated: [], same: 0, questions: [], days, weeks }
  const usedUndated = new Set<number>()

  for (const [key, { slot, marks }] of fileSlots) {
    const here = savedSlots.get(key) ?? null
    if (marks.absent) {
      const m = marks.absent
      if (!here) review.added.push({ ...slot, mark: m })
      else if (addsDetails(m, here)) review.details.push({ saved: here, mark: m })
      else review.same++
      continue
    }
    const colors = SEVERITY.filter((c) => marks[c])
    if (here) {
      const savedColor = here.color as Color
      // The file agrees with what is saved. With two colors in the file, the
      // saved one is the choice made last time: nothing to ask again.
      if (colors.includes(savedColor)) {
        if (addsDetails(marks[savedColor]!, here)) review.details.push({ saved: here, mark: marks[savedColor]! })
        else review.same++
        continue
      }
      review.questions.push({
        kind: 'color',
        id: key,
        ...slot,
        saved: here,
        options: colors,
        file: marks as Partial<Record<Color, ParsedMark>>,
        inFile: colors.length > 1,
      })
      continue
    }
    if (colors.length > 1) {
      review.questions.push({ kind: 'color', id: key, ...slot, saved: null, options: colors, file: marks as Partial<Record<Color, ParsedMark>>, inFile: true })
      continue
    }
    const m = marks[colors[0]]!
    // A saved no-day mark of this color and lesson in the week gets this day.
    const undated = slot.day
      ? undatedSaved.find((r) => !usedUndated.has(r.id) && r.student_id === slot.studentId && r.color === m.color && r.lesson === slot.lesson && weekStarts.get(r.week_id) === slot.week)
      : undefined
    if (undated) {
      usedUndated.add(undated.id)
      review.dated.push({ saved: undated, add: { ...slot, mark: m } })
    } else if (!slot.day && alreadyDated(slot, m.color)) review.same++
    else review.added.push({ ...slot, mark: m })
  }

  // Saved, on a covered day and of a covered kind, but not in the file.
  for (const [key, r] of savedSlots) {
    if (fileSlots.has(key) || usedUndated.has(r.id)) continue
    const wk = weekStarts.get(r.week_id)!
    const speaks = r.day ? covered.has(r.day) && kinds.has(r.color) : undatedColors.has(r.color)
    if (!speaks) continue
    review.questions.push({
      kind: 'missing',
      id: key,
      studentId: r.student_id,
      name: nameOf.get(r.student_id) ?? '',
      day: r.day,
      week: wk,
      lesson: r.lesson,
      saved: r,
    })
  }

  // Names: only a student with an ID, matched, whose saved name differs.
  for (const s of week.students) {
    const match = matches.get(studentKey(s))
    if (!s.nationalId || !match || match.fullName.trim() === s.fullName.trim()) continue
    review.questions.push({ kind: 'name', id: `name|${match.studentId}`, studentId: match.studentId, nationalId: s.nationalId, current: match.fullName, file: s.fullName })
  }

  const order = (q: Question) => (q.kind === 'name' ? `0|${q.current}` : `1|${q.name}|${q.day ?? ''}|${String(q.lesson).padStart(2, '0')}`)
  review.questions.sort((a, b) => order(a).localeCompare(order(b), 'he'))
  return review
}

/** What a question is set to when the teacher hasn't answered: keep what is saved. */
export function defaultAnswer(q: Question): Answer {
  if (q.kind !== 'color' || q.saved) return 'keep'
  return q.options[0]
}

const details = (m: MarkDetails) => ({
  subject: m.subject ?? null,
  teacher: m.teacher ?? null,
  topic: m.topic ?? null,
  justification: m.justification ?? null,
  note: m.note ?? null,
})

const addRow = (a: { day: string | null; week: string; lesson: number; mark: ParsedMark }) => ({
  national_id: a.mark.nationalId,
  ...(a.mark.nationalId ? {} : { full_name: a.mark.fullName }),
  color: a.mark.color,
  day: a.day,
  ...(a.day ? {} : { week: a.week }),
  lesson: a.lesson,
  ...details(a.mark),
})

/** The teacher's answers (missing ones take the default) as apply_import's lists. */
export function resolve(week: ParsedWeek, review: Review, answers: Record<string, Answer>): ImportPlan {
  const answer = (q: Question) => answers[q.id] ?? defaultAnswer(q)
  const add = [...review.added.map(addRow), ...review.dated.map((d) => addRow(d.add))]
  const replace: Record<string, unknown>[] = review.details.map(({ saved, mark }) => ({ id: saved.id, expect: saved.color, color: saved.color, ...details(mark) }))
  const remove = review.dated.map(({ saved }) => ({ id: saved.id, expect: saved.color }))
  const names: ImportPlan['names'] = []

  for (const q of review.questions) {
    const a = answer(q)
    if (q.kind === 'name') {
      if (a === 'file') names.push({ national_id: q.nationalId, full_name: q.file })
    } else if (q.kind === 'missing') {
      if (a === 'delete') remove.push({ id: q.saved.id, expect: q.saved.color })
    } else if (isColor(a)) {
      const mark = q.file[a]!
      if (q.saved) {
        if (a !== q.saved.color) replace.push({ id: q.saved.id, expect: q.saved.color, color: a, ...details(mark) })
      } else add.push(addRow({ ...q, mark }))
    }
  }

  const changed = add.length + replace.length + remove.length
  return {
    students: week.students.map((s) => ({ national_id: s.nationalId, full_name: s.fullName })),
    weeks: review.weeks,
    add,
    replace,
    remove,
    names,
    otherGroups: (week.otherGroups ?? []).map((g) => ({
      national_id: g.nationalId,
      ...(g.nationalId ? {} : { full_name: g.fullName }),
      day: g.day,
      lesson: g.lesson,
    })),
    // The event detail says nothing about groups; the other files replace them on their days.
    otherDays: week.events ? [] : review.days,
    summary: { days: review.days, marks: changed, events: Boolean(week.events) },
  }
}

/** The counts the review's top line and the save bar show. */
export function reviewCounts(review: Review) {
  const colorQs = review.questions.filter((q) => q.kind === 'color').length
  const missing = review.questions.filter((q) => q.kind === 'missing').length
  const names = review.questions.filter((q) => q.kind === 'name').length
  return { added: review.added.length, conflicts: colorQs, missing, names, details: review.details.length + review.dated.length }
}

/** New marks per day and kind, to show what an upload brings. */
export function addedByDay(review: Review): { day: string; counts: Partial<Record<MarkKind, number>> }[] {
  const by = new Map<string, Partial<Record<MarkKind, number>>>()
  for (const a of review.added) {
    const day = a.day ?? a.week
    const c = by.get(day) ?? {}
    c[a.mark.color] = (c[a.mark.color] ?? 0) + 1
    by.set(day, c)
  }
  return [...by].sort(([a], [b]) => a.localeCompare(b)).map(([day, counts]) => ({ day, counts }))
}
