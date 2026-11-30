import type { Status } from '@/lib/status'
import { dayMonth } from '@/lib/format'
import { cn } from '@/lib/cn'
import { STATUS_WORD, StatusShape } from '@/components/ui/StatusBadge'

export interface StripWeek {
  startsOn: string
  status: Status | null
}

/** The last weeks, oldest first in reading order (right to left). Tapping one switches the week. */
export function WeekStrip({ weeks, current, onSelect }: { weeks: StripWeek[]; current: string; onSelect: (startsOn: string) => void }) {
  return (
    <ol className="flex gap-2 overflow-x-auto pb-1">
      {weeks.map((w) => (
        <li key={w.startsOn}>
          <button
            type="button"
            onClick={() => onSelect(w.startsOn)}
            aria-current={w.startsOn === current ? 'true' : undefined}
            aria-label={`שבוע ${dayMonth(w.startsOn)}: ${w.status ? STATUS_WORD[w.status] : 'לא ברשימה'}`}
            className={cn(
              'flex min-h-16 min-w-16 flex-col items-center justify-center gap-1 rounded-xl border px-2',
              w.startsOn === current ? 'border-action bg-surface ring-2 ring-action' : 'border-line bg-surface hover:bg-sunk',
            )}
          >
            {w.status ? <StatusShape status={w.status} size={20} /> : <span className="h-5 text-ink-3" aria-hidden>–</span>}
            <span className="num text-[0.9rem] text-ink-2">{dayMonth(w.startsOn)}</span>
          </button>
        </li>
      ))}
    </ol>
  )
}
