import { cn } from '@/lib/cn'
import type { View } from '@/features/class/hooks'

const LABEL: Record<View, string> = { week: 'שבועי', day: 'יומי' }

/** Weekly or daily: a two-part switch, full width on a phone. */
export function ViewToggle({ value, onChange }: { value: View; onChange: (v: View) => void }) {
  return (
    <div role="group" aria-label="תצוגה" className="grid w-full grid-cols-2 gap-1 rounded-xl bg-sunk p-1 sm:w-64">
      {(['week', 'day'] as const).map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={cn(
            'min-h-11 rounded-lg font-medium transition-colors',
            value === v ? 'bg-surface text-ink shadow-[0_1px_3px_rgb(16_24_40/0.12)]' : 'text-ink-2 hover:text-ink',
          )}
        >
          {LABEL[v]}
        </button>
      ))}
    </div>
  )
}
