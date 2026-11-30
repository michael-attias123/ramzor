import { useState } from 'react'
import { Check } from 'lucide-react'
import type { Color } from '@/import/types'
import { addDays } from '@/lib/dates'
import { DAY_LETTERS, DAY_NAMES, dayMonth, marksPhrase } from '@/lib/format'
import { cn } from '@/lib/cn'
import { STATUS_WORD, StatusShape } from '@/components/ui/StatusBadge'

interface Mark {
  color: Color
  day: string | null
  lesson: number
}

const COLORS: Color[] = ['red', 'yellow', 'green']
const TINT: Record<Color, string> = {
  red: 'bg-red-tint text-red-text border-red-lamp/40',
  yellow: 'bg-yellow-tint text-yellow-text border-yellow-lamp/50',
  green: 'bg-green-tint text-green-text border-green-lamp/40',
}
const CELL_TINT: Record<Color, string> = { red: 'bg-red-tint', yellow: 'bg-yellow-tint', green: 'bg-green-tint' }

/** One mark, or several in the same cell: the shape, with a count when there is more than one. */
function CellMark({ color, n, label }: { color: Color; n: number; label: string }) {
  return (
    <span role="img" aria-label={label} className="flex items-center justify-center gap-0.5">
      <StatusShape status={color} size={18} />
      {n > 1 && <span className={cn('num text-[0.8rem] font-semibold', TINT[color].split(' ')[1])}>{n}</span>}
    </span>
  )
}

/**
 * The student's week as a timetable: lessons across, days down. Red marks
 * carry a day in the export, so they sit in their day's row. Yellow and green
 * exports give only the lesson number for the whole week, so each has one
 * "all week" row under the same lesson columns. Filters above choose which
 * colors show; all are on by default.
 */
export function WeekGrid({ startsOn, marks }: { startsOn: string; marks: Mark[] }) {
  const [shown, setShown] = useState<Record<Color, boolean>>({ red: true, yellow: true, green: true })
  const count = (c: Color) => marks.filter((m) => m.color === c).length

  const maxLesson = Math.max(7, ...marks.map((m) => m.lesson))
  const lessons = Array.from({ length: maxLesson + 1 }, (_, i) => i)
  const days = Array.from({ length: 7 }, (_, i) => addDays(startsOn, i))
  const n = (color: Color, lesson: number, day: string | null = null) =>
    marks.filter((m) => m.color === color && m.lesson === lesson && (color !== 'red' || m.day === day)).length
  const none = !COLORS.some((c) => shown[c])

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="אילו סימונים להציג" className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={shown[c]}
            onClick={() => setShown((s) => ({ ...s, [c]: !s[c] }))}
            className={cn(
              'flex min-h-11 items-center justify-center gap-1 rounded-full border px-2 text-[0.95rem] font-medium whitespace-nowrap transition-colors sm:px-3.5 sm:text-base',
              shown[c] ? TINT[c] : 'border-line bg-surface text-ink-2 hover:bg-sunk',
            )}
          >
            {shown[c] && <Check size={15} aria-hidden className="hidden sm:block" />}
            <StatusShape status={c} size={15} className={shown[c] ? undefined : 'opacity-50'} />
            {STATUS_WORD[c]}
            <span className="num text-[0.9rem] opacity-80">{count(c)}</span>
          </button>
        ))}
      </div>

      {none ? (
        <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-ink-2">בחרו לפחות צבע אחד כדי לראות סימונים</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[20rem] table-fixed border-separate border-spacing-1 text-center">
            <caption className="sr-only">סימוני השבוע לפי יום ושיעור</caption>
            <thead>
              <tr>
                <th scope="col" className="w-[4.75rem] text-start text-[0.9rem] font-medium text-ink-2">שיעור</th>
                {lessons.map((l) => (
                  <th key={l} scope="col" className="num text-[0.95rem] font-medium text-ink-2">{l}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.red &&
                days.map((day, i) => (
                  <tr key={day}>
                    <th scope="row" className="text-start font-medium whitespace-nowrap">
                      <span aria-hidden>{DAY_LETTERS[i]}</span>
                      <span className="sr-only">יום {DAY_NAMES[i]} {dayMonth(day)}</span>
                      <span className="num ms-1 text-[0.8rem] text-ink-3" aria-hidden>{dayMonth(day)}</span>
                    </th>
                    {lessons.map((l) => {
                      const k = n('red', l, day)
                      return (
                        <td key={l} className={cn('h-9 rounded-md', k ? CELL_TINT.red : 'bg-sunk')}>
                          {k > 0 && <CellMark color="red" n={k} label={`${marksPhrase(k, 'red')} בשיעור ${l}`} />}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              {(shown.yellow || shown.green) && (
                <tr>
                  <th colSpan={lessons.length + 1} scope="colgroup" className="pt-3 pb-1 text-start text-[0.9rem] font-medium text-ink-2">
                    לאורך השבוע <span className="font-normal text-ink-3">(בקובץ אין יום לצהוב ולירוק)</span>
                  </th>
                </tr>
              )}
              {(['yellow', 'green'] as const)
                .filter((c) => shown[c])
                .map((c) => (
                  <tr key={c}>
                    <th scope="row" className="text-start font-medium whitespace-nowrap">
                      <span className="flex items-center gap-1">
                        <StatusShape status={c} size={14} />
                        {STATUS_WORD[c]}
                      </span>
                    </th>
                    {lessons.map((l) => {
                      const k = n(c, l)
                      return (
                        <td key={l} className={cn('h-9 rounded-md', k ? CELL_TINT[c] : 'bg-sunk')}>
                          {k > 0 && (
                            <CellMark color={c} n={k} label={`${marksPhrase(k, c)} בשיעור ${l}`} />
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
