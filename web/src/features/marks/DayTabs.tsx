import { addDays } from '@/lib/dates'
import { DAY_LETTERS, DAY_NAMES, dayMonth } from '@/lib/format'
import { cn } from '@/lib/cn'

/**
 * The seven days of a week as one row of buttons: the day's letter and date,
 * and a small dot on a day that has marks. Days after `lastDay` are disabled.
 */
export function DayTabs({ startsOn, value, onChange, marked, lastDay }: {
  startsOn: string
  value: string
  onChange: (day: string) => void
  marked?: Set<string>
  lastDay?: string
}) {
  return (
    <div role="group" aria-label="בחירת יום" className="grid grid-cols-7 gap-1">
      {Array.from({ length: 7 }, (_, i) => addDays(startsOn, i)).map((day, i) => {
        const on = day === value
        const has = marked?.has(day)
        return (
          <button
            key={day}
            type="button"
            aria-pressed={on}
            disabled={!!lastDay && day > lastDay}
            onClick={() => onChange(day)}
            className={cn(
              'relative flex min-h-14 flex-col items-center justify-center rounded-lg border leading-tight transition-colors',
              'disabled:cursor-not-allowed disabled:opacity-40',
              on ? 'border-action bg-action/10 text-action-hover ring-1 ring-action' : 'border-line bg-surface text-ink hover:bg-sunk disabled:hover:bg-surface',
            )}
          >
            <span aria-hidden className="font-medium">{DAY_LETTERS[i]}</span>
            <span aria-hidden className={cn('num text-[0.8rem]', on ? 'text-action-hover' : 'text-ink-2')}>{dayMonth(day)}</span>
            <span className="sr-only">יום {DAY_NAMES[i]} {dayMonth(day)}{has ? ', יש סימונים' : ''}</span>
            {has && <span aria-hidden className={cn('absolute top-1.5 end-1.5 size-1.5 rounded-full', on ? 'bg-action' : 'bg-ink-3')} />}
          </button>
        )
      })}
    </div>
  )
}
