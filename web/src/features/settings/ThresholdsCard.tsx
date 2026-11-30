import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { statusOf, type Thresholds } from '@/lib/status'
import { Button } from '@/components/ui/Button'
import { ErrorNote, Section } from '@/components/ui/Section'
import { StatusShape } from '@/components/ui/StatusBadge'
import { useToast } from '@/components/ui/Toast'
import { useClassWeek, useSaveThresholds, useThresholds, useWeeks } from '@/features/class/hooks'
import { weekRange } from '@/lib/format'

function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  const btn = 'flex size-11 items-center justify-center rounded-xl border border-line bg-surface hover:bg-sunk disabled:opacity-35'
  return (
    <span role="group" aria-label={label} className="inline-flex items-center gap-1 align-middle">
      <button type="button" className={btn} onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={`פחות (${label})`}>
        <Minus size={18} aria-hidden />
      </button>
      <output aria-live="polite" className="num min-w-8 text-center text-xl font-semibold">{value}</output>
      <button type="button" className={btn} onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`יותר (${label})`}>
        <Plus size={18} aria-hidden />
      </button>
    </span>
  )
}

function Rule({ status, word, children }: { status: 'red' | 'yellow' | 'green'; word: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 py-3 first:pt-0 sm:flex-row sm:items-start sm:gap-4">
      <p className="flex min-w-20 items-center gap-2 pt-2 text-lg font-semibold">
        <StatusShape status={status} size={20} />
        {word}
      </p>
      <div className="flex flex-col gap-1">{children}</div>
    </div>
  )
}

function Line({ children }: { children: React.ReactNode }) {
  return <p className="flex flex-wrap items-center gap-x-1 text-lg">{children}</p>
}

export function ThresholdsCard() {
  const saved = useThresholds()
  const [draft, setDraft] = useState<Thresholds | null>(null)
  const t = draft ?? saved
  const save = useSaveThresholds()
  const toast = useToast()
  const weeks = useWeeks()
  const latest = weeks.data?.[0]
  const { rows } = useClassWeek(latest?.id, undefined)
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(saved)

  const set = (patch: Partial<Thresholds>) => {
    const next = { ...t, ...patch }
    // A red threshold at or below the yellow one would make "yellow by red" impossible.
    if (next.yellow_min_red >= next.red_min_red) next.yellow_min_red = next.red_min_red - 1
    setDraft(next)
  }

  const live = { red: 0, yellow: 0, green: 0 }
  for (const r of rows) live[statusOf(r.counts, t)]++

  return (
    <Section title="מתי תלמיד באדום או בצהוב" description="הכללים חלים על כל שבוע בנפרד.">
      <div className="flex flex-col divide-y divide-line">
        <Rule status="red" word="אדום">
          <Line>
            מ־
            <Stepper label="סימונים אדומים לאדום" value={t.red_min_red} min={2} max={20} onChange={(v) => set({ red_min_red: v })} />
            סימונים אדומים בשבוע
          </Line>
        </Rule>
        <Rule status="yellow" word="צהוב">
          <Line>
            מ־
            <Stepper label="סימונים אדומים לצהוב" value={t.yellow_min_red} min={1} max={t.red_min_red - 1} onChange={(v) => set({ yellow_min_red: v })} />
            סימונים אדומים,
          </Line>
          <Line>
            או מ־
            <Stepper label="סימונים צהובים לצהוב" value={t.yellow_min_yellow} min={1} max={20} onChange={(v) => set({ yellow_min_yellow: v })} />
            סימונים צהובים
          </Line>
        </Rule>
        <Rule status="green" word="ירוק">
          <p className="py-1 text-lg">כל השאר</p>
        </Rule>
      </div>
      {latest && (
        <p className="mt-2 border-t border-line pt-4 text-lg" aria-live="polite">
          עם הכללים האלה, בשבוע <span className="num">{weekRange(latest.starts_on, latest.ends_on)}</span>:{' '}
          <span className="num font-semibold text-red-text">{live.red}</span> באדום,{' '}
          <span className="num font-semibold text-yellow-text">{live.yellow}</span> בצהוב,{' '}
          <span className="num font-semibold text-green-text">{live.green}</span> בירוק.
        </p>
      )}
      {save.error && <div className="mt-3"><ErrorNote>השמירה לא הצליחה. נסו שוב.</ErrorNote></div>}
      {/* Saving appears only once something changed, so the screen keeps one primary action (the upload). */}
      {(dirty || save.isPending) && (
        <div className="mt-4 flex flex-wrap gap-3">
          <Button disabled={save.isPending} onClick={() => save.mutate(t, { onSuccess: () => { setDraft(null); toast('הכללים נשמרו') } })}>
            {save.isPending ? 'שומרים…' : 'שמירת הכללים'}
          </Button>
          <Button variant="secondary" disabled={save.isPending} onClick={() => setDraft(null)}>ביטול השינוי</Button>
        </div>
      )}
    </Section>
  )
}
