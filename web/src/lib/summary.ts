import type { Color } from '@/import/types'
import { dayName, joinHebrew, lessonsPhrase, marksPhrase } from './format'

interface Mark {
  color: Color
  day: string | null
  lesson: number
}

/**
 * One sentence for a person, e.g.
 * "השבוע: 3 סימונים אדומים, כולם ביום ראשון בשיעורים 2, 4 ו־5. גם 4 סימונים ירוקים."
 */
export function weekSummary(marks: Mark[]): string {
  const red = marks.filter((m) => m.color === 'red')
  const yellow = marks.filter((m) => m.color === 'yellow').length
  const green = marks.filter((m) => m.color === 'green').length
  if (marks.length === 0) return 'השבוע אין סימונים.'

  const parts: string[] = []
  if (red.length) {
    const byDay = new Map<string, number[]>()
    for (const m of [...red].sort((a, b) => String(a.day).localeCompare(String(b.day)))) {
      byDay.set(m.day!, [...(byDay.get(m.day!) ?? []), m.lesson])
    }
    const days = [...byDay.entries()]
    if (days.length === 1) {
      const [day, lessons] = days[0]
      const where = `ביום ${dayName(day)} ב${lessonsPhrase(lessons)}`
      parts.push(red.length === 1 ? `${marksPhrase(1, 'red')}, ${where}` : `${marksPhrase(red.length, 'red')}, כולם ${where}`)
    } else {
      const where = days.map(([day, lessons]) => `ביום ${dayName(day)} (${lessonsPhrase(lessons)})`)
      parts.push(`${marksPhrase(red.length, 'red')}: ${joinHebrew(where)}`)
    }
  }
  const others = [yellow ? marksPhrase(yellow, 'yellow') : '', green ? marksPhrase(green, 'green') : ''].filter(Boolean)
  if (!red.length) return `השבוע: ${joinHebrew(others)}.`
  return others.length ? `השבוע: ${parts[0]}. וגם ${joinHebrew(others)}.` : `השבוע: ${parts[0]}.`
}
