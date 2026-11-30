import { Hand } from 'lucide-react'
import type { DayColor } from '@/lib/dayColor'
import { cn } from '@/lib/cn'
import { STATUS_WORD, StatusShape } from '@/components/ui/StatusBadge'

const TONE = {
  red: 'bg-red-tint text-red-text',
  yellow: 'bg-yellow-tint text-yellow-text',
  green: 'bg-green-tint text-green-text',
} as const

/** A day's color as a pill (shape and word), with a small hand when the teacher set it. */
export function DayColorBadge({ value, className }: { value: DayColor; className?: string }) {
  return (
    <span
      className={cn('inline-flex min-w-[4.75rem] items-center gap-1.5 rounded-full px-2.5 py-1 font-medium whitespace-nowrap', TONE[value.color], className)}
      title={value.manual ? 'נקבע ידנית' : 'לפי הסימונים'}
    >
      <StatusShape status={value.color} size={16} />
      {STATUS_WORD[value.color]}
      {value.manual && (
        <>
          <Hand size={14} aria-hidden />
          <span className="sr-only">, נקבע ידנית</span>
        </>
      )}
    </span>
  )
}
