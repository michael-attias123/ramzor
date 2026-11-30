import { ArrowDown, ArrowUp, Minus } from 'lucide-react'
import type { Status } from '@/lib/status'
import { cn } from '@/lib/cn'
import { STATUS_WORD, StatusShape } from '@/components/ui/StatusBadge'

const ORDER: Status[] = ['red', 'yellow', 'green']

/** Each card carries its status tint with dark text, like the pills. */
const TINT: Record<Status, string> = {
  red: 'bg-red-tint text-red-text',
  yellow: 'bg-yellow-tint text-yellow-text',
  green: 'bg-green-tint text-green-text',
}

/** Fewer red or yellow students is good news; more green students is good news. */
function Change({ status, now, before }: { status: Status; now: number; before: number }) {
  const diff = now - before
  if (diff === 0) {
    return (
      <span className="flex items-center gap-1">
        <Minus size={15} aria-hidden />
        {/* Short on a phone's narrow card, the full sentence from sm up and for screen readers. */}
        <span className="sm:hidden" aria-hidden>ללא שינוי</span>
        <span className="sr-only sm:not-sr-only">כמו בשבוע שעבר</span>
      </span>
    )
  }
  const good = status === 'green' ? diff > 0 : diff < 0
  return (
    <span className={cn('flex items-center gap-1 font-medium', good ? 'text-green-text' : 'text-red-text')}>
      {diff > 0 ? <ArrowUp size={15} aria-hidden /> : <ArrowDown size={15} aria-hidden />}
      <span>
        <span className="num">{Math.abs(diff)}</span> {diff > 0 ? 'יותר' : 'פחות'}
        <span className="sr-only sm:not-sr-only"> מהשבוע שעבר</span>
      </span>
    </span>
  )
}

/**
 * The week in three KPI cards: how many students are in each status, and how
 * that moved since the previous upload. A card is also the list's filter.
 */
export function SummaryCards({ counts, previous, caption, filter, onFilter }: {
  counts: Record<Status, number>
  previous: Record<Status, number> | null
  /** A line under each count, for the daily view ("students with a mark"). */
  caption?: string
  filter: Status | null
  onFilter: (s: Status | null) => void
}) {
  return (
    <div role="group" aria-label={`${caption ? "סיכום היום" : "סיכום השבוע"}. בחירה בכרטיס מסננת את הרשימה`} className="grid grid-cols-3 gap-2.5 sm:gap-3">
      {ORDER.map((s) => {
        const on = filter === s
        return (
          <button
            key={s}
            type="button"
            aria-pressed={on}
            onClick={() => onFilter(on ? null : s)}
            className={cn(
              'flex min-h-28 flex-col items-start gap-1 rounded-xl border p-3 text-start transition-[box-shadow,border-color,opacity] sm:p-4',
              'shadow-[0_1px_2px_rgb(16_24_40/0.05)] hover:shadow-[0_2px_8px_rgb(16_24_40/0.1)]',
              TINT[s],
              // The selected card's ring marks the filter; the others keep full color, so their text stays AA.
              on ? 'border-action ring-2 ring-action' : 'border-transparent',
            )}
          >
            <span className="flex items-center gap-1.5 font-medium">
              <StatusShape status={s} size={15} />
              {STATUS_WORD[s]}
            </span>
            <span className="num text-4xl leading-tight font-semibold">{counts[s]}</span>
            {caption && <span className="text-[0.85rem] leading-snug">{caption}</span>}
            {previous && (
              <span className="text-[0.85rem] leading-snug">
                <Change status={s} now={counts[s]} before={previous[s]} />
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
