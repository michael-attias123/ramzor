import { useRef, useState, type DragEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, FileSpreadsheet, Minus, Upload } from 'lucide-react'
import { combineFiles, type Combined } from '@/import/combine'
import { ImportError } from '@/import/parseWorkbook'
import { COLOR_LABEL, COLORS } from '@/import/types'
import { weekRange } from '@/lib/format'
import { cn } from '@/lib/cn'
import { Button } from '@/components/ui/Button'
import { ErrorNote, Section } from '@/components/ui/Section'
import { useToast } from '@/components/ui/Toast'
import { useClass } from '@/app/ClassContext'
import { useImportWeek, useWeeks } from '@/features/class/hooks'

type State = { kind: 'idle' } | { kind: 'reading' } | { kind: 'error'; message: string } | { kind: 'ready'; combined: Combined }

const message = (err: unknown) => (err instanceof ImportError ? err.message : 'משהו השתבש בקריאת הקבצים. נסו שוב.')

export function UploadCard() {
  const cls = useClass()
  const weeks = useWeeks()
  const save = useImportWeek()
  const toast = useToast()
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const [state, setState] = useState<State>({ kind: 'idle' })
  const [dragging, setDragging] = useState(false)

  async function take(files: File[]) {
    if (files.length === 0) return
    save.reset()
    setState({ kind: 'reading' })
    try {
      // read-excel-file is loaded only when someone uploads.
      const { readFile } = await import('@/import/readFile')
      const parsed = []
      for (const f of files) {
        try {
          parsed.push(await readFile(f))
        } catch (err) {
          throw new ImportError(`${f.name}: ${message(err)}`)
        }
      }
      setState({ kind: 'ready', combined: combineFiles(parsed, cls.name) })
    } catch (err) {
      setState({ kind: 'error', message: message(err) })
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    take([...e.dataTransfer.files])
  }

  const week = state.kind === 'ready' ? state.combined.week : null
  const exists = week && weeks.data?.some((w) => w.starts_on === week.startsOn)

  return (
    <Section id="upload" title="העלאת שבוע" description="בחרו את קובצי האקסל של השבוע, עד שלושה יחד: ירוק, צהוב ואדום.">
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          '-m-2 flex flex-col items-center gap-3 rounded-xl px-4 py-6 text-center transition-colors',
          dragging && 'bg-sunk outline-2 outline-action outline-dashed',
        )}
      >
        <FileSpreadsheet size={36} aria-hidden className="text-action" />
        <p className="text-ink-2">אפשר גם לגרור את הקבצים לכאן</p>
        <Button size="lg" onClick={() => input.current?.click()} disabled={state.kind === 'reading' || save.isPending}>
          <Upload size={20} aria-hidden />
          בחירת קבצים
        </Button>
        <input
          ref={input}
          type="file"
          multiple
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          tabIndex={-1}
          aria-label="בחירת קבצים"
          onChange={(e) => {
            take([...(e.target.files ?? [])])
            e.target.value = ''
          }}
        />
      </div>

      <div aria-live="polite" className="mt-4 flex flex-col gap-3 empty:hidden">
        {state.kind === 'reading' && <p className="text-ink-2">קוראים את הקבצים…</p>}
        {state.kind === 'error' && <ErrorNote>{state.message}</ErrorNote>}
        {state.kind === 'ready' && week && (
          <div className="flex flex-col gap-3 border-t border-line pt-4" data-testid="preview">
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-lg font-medium">
              {COLORS.map((c) => {
                const on = week.colors.includes(c)
                return (
                  <li key={c} className={cn('flex items-center gap-1.5', !on && 'text-ink-3')}>
                    {on ? <Check size={20} aria-hidden className="text-green-text" /> : <Minus size={20} aria-hidden />}
                    {COLOR_LABEL[c]}
                    {!on && <span className="sr-only">לא נבחר</span>}
                  </li>
                )
              })}
            </ul>
            <p className="text-lg">
              {week.className} · <span className="num">{weekRange(week.startsOn, week.endsOn)}</span> · <span className="num">{week.students.length}</span> תלמידים
            </p>
            {state.combined.notes.map((n) => <p key={n} className="text-ink-2">{n}</p>)}
            {exists && (
              <p className="rounded-xl bg-yellow-tint px-3 py-2 text-yellow-text">השבוע כבר הועלה, השמירה תחליף את הצבעים שבחרתם</p>
            )}
            {save.error && <ErrorNote>השמירה לא הצליחה. בדקו את החיבור ונסו שוב.</ErrorNote>}
            <div className="flex flex-wrap gap-3">
              <Button
                size="lg"
                disabled={save.isPending}
                onClick={() =>
                  save.mutate(week, {
                    onSuccess: () => {
                      toast(`שבוע ${weekRange(week.startsOn, week.endsOn)} נשמר`)
                      setState({ kind: 'idle' })
                      navigate(`/?week=${week.startsOn}`)
                    },
                  })
                }
              >
                {save.isPending ? 'שומרים…' : 'שמירה'}
              </Button>
              <Button variant="secondary" size="lg" onClick={() => setState({ kind: 'idle' })} disabled={save.isPending}>
                ביטול
              </Button>
            </div>
          </div>
        )}
      </div>
    </Section>
  )
}
