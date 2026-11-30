import { parseISO, type ISODate } from './dates'

/** "29/11" */
export const dayMonth = (s: ISODate) => `${s.slice(8, 10)}/${s.slice(5, 7)}`

/** "29/11–05/12" */
export const weekRange = (from: ISODate, to: ISODate) => `${dayMonth(from)}–${dayMonth(to)}`

export const DAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']
export const DAY_LETTERS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']

export const dayName = (s: ISODate) => DAY_NAMES[parseISO(s).getDay()]

/** "סימון אדום אחד", "3 סימונים אדומים" */
export function marksPhrase(n: number, color: 'green' | 'yellow' | 'red'): string {
  const one = { green: 'סימון ירוק אחד', yellow: 'סימון צהוב אחד', red: 'סימון אדום אחד' }[color]
  const many = { green: 'סימונים ירוקים', yellow: 'סימונים צהובים', red: 'סימונים אדומים' }[color]
  return n === 1 ? one : `${n} ${many}`
}

/** "שיעור 2", "שיעורים 2, 4 ו־5" */
export function lessonsPhrase(lessons: number[]): string {
  const sorted = [...new Set(lessons)].sort((a, b) => a - b)
  if (sorted.length === 1) return `שיעור ${sorted[0]}`
  return `שיעורים ${sorted.slice(0, -1).join(', ')} ו־${sorted[sorted.length - 1]}`
}

/** "תלמיד אחד", "3 תלמידים", "אין תלמידים" */
/** "חיסור אחד", "3 חיסורים". */
export const missesPhrase = (n: number) => (n === 1 ? 'חיסור אחד' : `${n} חיסורים`)

export const studentsPhrase = (n: number) => (n === 0 ? 'אין תלמידים' : n === 1 ? 'תלמיד אחד' : `${n} תלמידים`)

/** Hebrew list: "א, ב ו־ג" */
export function joinHebrew(parts: string[]): string {
  if (parts.length <= 1) return parts.join('')
  const last = parts[parts.length - 1]
  return `${parts.slice(0, -1).join(', ')} ${/^\d/.test(last) ? 'ו־' : 'ו'}${last}`
}
