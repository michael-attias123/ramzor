import type { Status } from '@/lib/status'
import { cn } from '@/lib/cn'
import { STATUS_WORD, StatusShape } from '@/components/ui/StatusBadge'

const LENS: Record<Status, string> = {
  red: 'bg-red-lamp text-red-on-lamp',
  yellow: 'bg-yellow-lamp text-yellow-on-lamp',
  green: 'bg-green-lamp text-green-on-lamp',
}
const GLOW: Record<Status, string> = {
  red: 'shadow-[0_0_0_3px_var(--housing),0_0_0_6px_var(--red-lamp)]',
  yellow: 'shadow-[0_0_0_3px_var(--housing),0_0_0_6px_var(--yellow-lamp)]',
  green: 'shadow-[0_0_0_3px_var(--housing),0_0_0_6px_var(--green-lamp)]',
}

/**
 * The signature: the week as a horizontal traffic light. Each lens holds the
 * number of students in that status; tapping one filters the list, and the
 * other lenses dim, as if only that light were on.
 */
export function SignalTiles({ counts, filter, onFilter }: {
  counts: Record<Status, number>
  filter: Status | null
  onFilter: (s: Status | null) => void
}) {
  const order: Status[] = ['red', 'yellow', 'green']
  return (
    <div role="group" aria-label="סיכום השבוע. בחירה מסננת את הרשימה" className="rounded-[1.75rem] bg-housing p-2.5 shadow-[0_8px_24px_rgb(10_20_40/0.18)]">
      <div className="grid grid-cols-3 gap-2.5">
        {order.map((s) => {
          const on = filter === null || filter === s
          return (
            <button
              key={s}
              type="button"
              aria-pressed={filter === s}
              onClick={() => onFilter(filter === s ? null : s)}
              className={cn(
                'lens-on flex min-h-24 flex-col items-center justify-center gap-0.5 rounded-[1.25rem] py-3 sm:min-h-28',
                LENS[s],
                on ? 'opacity-100' : 'opacity-35 saturate-50',
                filter === s && GLOW[s],
              )}
            >
              <span className="num text-4xl leading-none font-semibold sm:text-5xl">{counts[s]}</span>
              <span className="flex items-center gap-1 font-medium">
                <StatusShape status={s} size={14} className="[&>*]:fill-current" />
                {STATUS_WORD[s]}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
