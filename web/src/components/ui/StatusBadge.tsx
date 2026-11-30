import type { Status } from '@/lib/status'
import { cn } from '@/lib/cn'

export const STATUS_WORD: Record<Status, string> = { red: 'אדום', yellow: 'צהוב', green: 'ירוק' }

/**
 * The status shape: a road-sign octagon for red, a warning triangle for
 * yellow, a circle for green. Color is never the only signal.
 */
export function StatusShape({ status, size = 18, className }: { status: Status; size?: number; className?: string }) {
  const fill = { red: 'var(--red-lamp)', yellow: 'var(--yellow-lamp)', green: 'var(--green-lamp)' }[status]
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" className={cn('shrink-0', className)}>
      {status === 'red' && <polygon points="6,1 14,1 19,6 19,14 14,19 6,19 1,14 1,6" fill={fill} />}
      {status === 'yellow' && (
        <polygon points="10,1.5 19,18 1,18" fill={fill} stroke="var(--yellow-on-lamp)" strokeOpacity="0.35" strokeWidth="1" strokeLinejoin="round" />
      )}
      {status === 'green' && <circle cx="10" cy="10" r="9" fill={fill} />}
    </svg>
  )
}

const TONE: Record<Status, string> = {
  red: 'bg-red-tint text-red-text',
  yellow: 'bg-yellow-tint text-yellow-text',
  green: 'bg-green-tint text-green-text',
}

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  return (
    <span
      className={cn('inline-flex min-w-[4.75rem] items-center gap-1.5 rounded-full px-2.5 py-1 font-medium', TONE[status], className)}
    >
      <StatusShape status={status} size={16} />
      {STATUS_WORD[status]}
    </span>
  )
}
