import { addDays } from '@/lib/dates'
import { DAY_LETTERS, DAY_NAMES, dayMonth } from '@/lib/format'
import { cn } from '@/lib/cn'

/** Days × lessons for the red marks. A marked cell is a solid red octagon, so it reads without color too. */
export function RedGrid({ startsOn, marks }: { startsOn: string; marks: { day: string | null; lesson: number }[] }) {
  const maxLesson = Math.max(7, ...marks.map((m) => m.lesson))
  const lessons = Array.from({ length: maxLesson + 1 }, (_, i) => i)
  const days = Array.from({ length: 7 }, (_, i) => addDays(startsOn, i))
  const has = (day: string, lesson: number) => marks.some((m) => m.day === day && m.lesson === lesson)

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[19rem] table-fixed border-separate border-spacing-1 text-center">
        <caption className="sr-only">סימונים אדומים לפי יום ושיעור</caption>
        <thead>
          <tr>
            <th scope="col" className="w-[4.5rem] text-start text-[0.9rem] font-medium text-ink-2">שיעור</th>
            {lessons.map((l) => (
              <th key={l} scope="col" className="num text-[0.95rem] font-medium text-ink-2">{l}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days.map((day, i) => (
            <tr key={day}>
              <th scope="row" className="text-start font-medium whitespace-nowrap">
                <span aria-hidden>{DAY_LETTERS[i]}</span>
                <span className="sr-only">יום {DAY_NAMES[i]} {dayMonth(day)}</span>
                <span className="num ms-1 text-[0.8rem] text-ink-3" aria-hidden>{dayMonth(day)}</span>
              </th>
              {lessons.map((l) => {
                const on = has(day, l)
                return (
                  <td key={l} className={cn('h-9 rounded-md', on ? 'bg-red-tint' : 'bg-sunk')}>
                    {on && (
                      <svg viewBox="0 0 20 20" className="mx-auto size-5" role="img" aria-label={`סימון אדום בשיעור ${l}`}>
                        <polygon points="6,1 14,1 19,6 19,14 14,19 6,19 1,14 1,6" fill="var(--red-lamp)" />
                      </svg>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
