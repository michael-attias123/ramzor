import type { Color } from '@/import/types'
import type { DayColor } from './dayColor'
import { dayMonth, dayName, missesPhrase } from './format'
import { lessonDetails, type LessonDetails } from './details'

/** One lesson of the day: its color, or null for an absence. */
export interface DayItem {
  lesson: number
  color: Color | null
}

/** A student's day, as it is shared (an image in a chat, lib: features/share). */
export interface DayCard {
  className: string
  name: string
  day: string
  /** "יום שלישי 24/11" */
  heading: string
  /** By lesson; a missed lesson is an item with no color. */
  items: DayItem[]
  /** Missed every lesson the class had: one "חיסור כל היום" instead of a chip per lesson. */
  allDayAbsent: boolean
  /** "2 אדום · 1 צהוב · 4 ירוק · חיסור אחד" */
  summary: string
  /** Lessons with a teacher's note: "שיעור 3 · אנגלית · נכח אבל לא עבד". */
  notes: string[]
  dayColor: Color | null
  /** The message next to the image. */
  text: string
}

const ORDER: Color[] = ['red', 'yellow', 'green']
const WORD: Record<Color, string> = { red: 'אדום', yellow: 'צהוב', green: 'ירוק' }

export function dayCard(input: {
  className: string
  name: string
  day: string
  /** The student's marks that day. */
  marks: ({ color: Color; lesson: number } & LessonDetails)[]
  /** The student's explicit absences that day, for their notes. */
  absentRows?: ({ lesson: number } & LessonDetails)[]
  /** Lessons missed, and every lesson the class had (lib/absence.ts). */
  absent: number[]
  held: number[]
  dayColor: DayColor | null
}): DayCard {
  const items: DayItem[] = [
    ...input.marks.map((m) => ({ lesson: m.lesson, color: m.color })),
    ...input.absent.map((lesson) => ({ lesson, color: null })),
  ].sort((a, b) => a.lesson - b.lesson || ORDER.indexOf(a.color ?? 'green') - ORDER.indexOf(b.color ?? 'green'))
  const allDayAbsent = input.marks.length === 0 && input.absent.length > 1 && input.absent.length === input.held.length

  const counts = ORDER.map((c) => [c, input.marks.filter((m) => m.color === c).length] as const).filter(([, n]) => n > 0)
  const parts = counts.map(([c, n]) => `${n} ${WORD[c]}`)
  if (input.absent.length) parts.push(allDayAbsent ? 'חיסור כל היום' : missesPhrase(input.absent.length))

  const heading = `יום ${dayName(input.day)} ${dayMonth(input.day)}`
  return {
    className: input.className,
    name: input.name,
    day: input.day,
    heading,
    items: allDayAbsent ? [] : items,
    allDayAbsent,
    summary: parts.length ? parts.join(' · ') : 'אין סימונים ביום הזה',
    notes: noteLines([...input.marks, ...(input.absentRows ?? [])]),
    dayColor: input.dayColor?.color ?? null,
    text: `${input.name} · ${heading}`,
  }
}

/** One line per lesson that has a note, in lesson order. */
function noteLines(rows: ({ lesson: number } & LessonDetails)[]): string[] {
  const lessons = [...new Set(rows.filter((r) => r.note).map((r) => r.lesson))].sort((a, b) => a - b)
  return lessons.map((l) => `שיעור ${l} · ${lessonDetails(rows.filter((r) => r.lesson === l))}`)
}
