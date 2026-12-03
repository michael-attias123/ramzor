import type { ReactNode } from 'react'
import { Check, Trash2, UserRound, UserX } from 'lucide-react'
import { addedByDay, defaultAnswer, reviewCounts, type Answer, type Question, type Review } from '@/import/diff'
import { KIND_LABEL, type Color, type MarkKind } from '@/import/types'
import { STATUS_WORD, StatusShape } from '@/components/ui/StatusBadge'
import { Button } from '@/components/ui/Button'
import { dayMonth, dayName } from '@/lib/format'
import { cn } from '@/lib/cn'

const ON: Record<Color, string> = {
  red: 'border-red-lamp bg-red-tint text-red-text ring-1 ring-red-lamp',
  yellow: 'border-yellow-lamp bg-yellow-tint text-yellow-text ring-1 ring-yellow-lamp',
  green: 'border-green-lamp bg-green-tint text-green-text ring-1 ring-green-lamp',
}
const ON_PLAIN = 'border-action bg-surface text-ink ring-2 ring-action'
const OFF = 'border-line bg-surface text-ink-2 hover:bg-sunk'

/** "3 התנגשויות", "התנגשות אחת" */
const count = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`)

/** One saved row's color or absence, as a word with its shape. */
function KindWord({ kind }: { kind: MarkKind }) {
  if (kind === 'absent') {
    return (
      <span className="inline-flex items-center gap-1.5">
        <UserX size={16} aria-hidden />
        חיסור
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <StatusShape status={kind} size={16} />
      {STATUS_WORD[kind]}
    </span>
  )
}

interface Choice {
  value: Answer
  label: ReactNode
  /** The color it stands for, if any: its tint when chosen. */
  color?: Color
}

function Choices({ label, choices, value, onChange }: { label: string; choices: Choice[]; value: Answer; onChange: (a: Answer) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-2 sm:grid-cols-2">
      {choices.map((c) => {
        const on = value === c.value
        return (
          <button
            key={c.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(c.value)}
            className={cn(
              'flex min-h-12 items-center gap-2 rounded-lg border px-3 py-2 text-start font-medium transition-colors',
              on ? (c.color ? ON[c.color] : ON_PLAIN) : OFF,
            )}
          >
            <span
              aria-hidden
              className={cn(
                'flex size-5 shrink-0 items-center justify-center rounded-full border',
                on ? 'border-current bg-current' : 'border-ink-3',
              )}
            >
              {on && <Check size={13} strokeWidth={3} className="text-surface" />}
            </span>
            <span className="flex flex-wrap items-center gap-x-1.5">{c.label}</span>
          </button>
        )
      })}
    </div>
  )
}

const from = (source: 'app' | 'file') => (source === 'app' ? 'מהאפליקציה' : 'מקובץ קודם')

/** Where a question is: "יום ג׳ 01/12 · שיעור 2 · אנגלית". */
function Where({ q }: { q: Exclude<Question, { kind: 'name' }> }) {
  const file = q.kind === 'color' ? Object.values(q.file)[0] : undefined
  const subject = file?.subject ?? q.saved?.subject
  const note = q.kind === 'color' ? Object.values(q.file).find((m) => m?.note)?.note : q.saved.note
  return (
    <p className="text-ink-2">
      {q.day ? (
        <>
          יום {dayName(q.day)} <span className="num">{dayMonth(q.day)}</span>
        </>
      ) : (
        'כל השבוע'
      )}{' '}
      · שיעור <span className="num">{q.lesson}</span>
      {subject && ` · ${subject}`}
      {note && <span className="block text-[0.95rem]">הערה: {note}</span>}
    </p>
  )
}

function QuestionRow({ q, value, onChange }: { q: Question; value: Answer; onChange: (a: Answer) => void }) {
  if (q.kind === 'name') {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-ink-2">בקובץ השם כתוב אחרת. איזה שם לשמור?</p>
        <Choices
          label="איזה שם לשמור"
          value={value}
          onChange={onChange}
          choices={[
            { value: 'keep', label: <>להשאיר: {q.current}</> },
            { value: 'file', label: <>לקחת מהקובץ: {q.file}</> },
          ]}
        />
      </div>
    )
  }
  if (q.kind === 'missing') {
    return (
      <div className="flex flex-col gap-2">
        <Where q={q} />
        <p className="text-ink-2">שמור, אבל לא מופיע בקובץ.</p>
        <Choices
          label={`שיעור ${q.lesson}: להשאיר או למחוק`}
          value={value}
          onChange={onChange}
          choices={[
            {
              value: 'keep',
              color: q.saved.color === 'absent' ? undefined : q.saved.color,
              label: (
                <>
                  להשאיר: <KindWord kind={q.saved.color} /> <span className="font-normal">({from(q.saved.source)})</span>
                </>
              ),
            },
            {
              value: 'delete',
              label: (
                <>
                  <Trash2 size={16} aria-hidden />
                  למחוק
                </>
              ),
            },
          ]}
        />
      </div>
    )
  }
  const choices: Choice[] = []
  if (q.saved) {
    const c = q.saved.color as Color
    choices.push({
      value: 'keep',
      color: c,
      label: (
        <>
          להשאיר: <KindWord kind={c} /> <span className="font-normal">({from(q.saved.source)})</span>
        </>
      ),
    })
  }
  for (const c of q.options) {
    choices.push({
      value: c,
      color: c,
      label: q.saved ? (
        <>
          לקחת מהקובץ: <KindWord kind={c} />
        </>
      ) : (
        <KindWord kind={c} />
      ),
    })
  }
  return (
    <div className="flex flex-col gap-2">
      <Where q={q} />
      {q.inFile && <p className="text-ink-2">בקובץ יש לשיעור הזה שני צבעים. איזה נכון?</p>}
      <Choices label={`שיעור ${q.lesson}: איזה צבע`} value={value} onChange={onChange} choices={choices} />
    </div>
  )
}

/** "15 ירוק, 6 צהוב, 19 אדום, 18 חיסורים" */
export function kindsPhrase(counts: Partial<Record<MarkKind, number>>): string {
  const parts: string[] = []
  for (const k of ['red', 'yellow', 'green'] as const) if (counts[k]) parts.push(`${counts[k]} ${KIND_LABEL[k]}`)
  if (counts.absent) parts.push(counts.absent === 1 ? 'חיסור אחד' : `${counts.absent} חיסורים`)
  return parts.join(', ')
}

/**
 * What an upload will change, before anything is saved. With no questions it
 * is one line and "שמירה". Otherwise each question, grouped by student, with
 * two (or more) large choices; all start on what is saved, so saving without
 * an answer changes nothing that is there.
 */
export function UploadReview({ review, answers, onAnswer, onAll, saving, onSave, onCancel }: {
  review: Review
  answers: Record<string, Answer>
  onAnswer: (id: string, a: Answer) => void
  /** Answer every question: keep what is saved, or take the file's. */
  onAll: (to: 'keep' | 'file') => void
  saving: boolean
  onSave: () => void
  onCancel: () => void
}) {
  const counts = reviewCounts(review)
  const questions = review.questions
  const valueOf = (q: Question) => answers[q.id] ?? defaultAnswer(q)
  // Changes to what is saved; picking one of two colors the file alone has changes nothing saved.
  const changes = questions.filter((q) => valueOf(q) !== 'keep' && !(q.kind === 'color' && !q.saved)).length
  const perDay = addedByDay(review)
  const days = review.days

  // Grouped by student, in the order the questions come (names first, then by name and lesson).
  const groups: { key: string; name: string; questions: Question[] }[] = []
  for (const q of questions) {
    const key = q.kind === 'name' ? q.studentId : q.studentId
    const name = q.kind === 'name' ? q.current : q.name
    const g = groups.find((x) => x.key === key)
    if (g) g.questions.push(q)
    else groups.push({ key, name, questions: [q] })
  }

  const headline = [
    counts.conflicts ? count(counts.conflicts, 'התנגשות אחת', 'התנגשויות') : null,
    counts.missing ? count(counts.missing, 'סימון אחד שאינו בקובץ', 'סימונים שאינם בקובץ') : null,
    counts.names ? count(counts.names, 'שם אחד ששונה', 'שמות ששונו') : null,
  ].filter(Boolean)

  return (
    <div className="flex flex-col gap-4" data-testid="review">
      <div className="flex flex-col gap-1.5">
        <p className="text-lg font-medium">
          {counts.added === 0 ? 'אין סימונים חדשים' : count(counts.added, 'סימון חדש אחד', 'סימונים חדשים')}
          {days.length > 0 && (
            <>
              {' · '}
              {days.length === 1 ? (
                <span className="num">{dayMonth(days[0])}</span>
              ) : (
                <>
                  <span className="num">{days.length}</span> ימים, <span className="num">{`${dayMonth(days[0])}–${dayMonth(days.at(-1)!)}`}</span>
                </>
              )}
            </>
          )}
        </p>
        {perDay.length > 1 && (
          <details className="text-ink-2">
            <summary className="min-h-11 cursor-pointer py-2.5 font-medium text-action">מה חדש בכל יום</summary>
            <ul className="flex flex-col gap-1 pb-1">
              {perDay.map(({ day, counts: c }) => (
                <li key={day}>
                  יום {dayName(day)} <span className="num">{dayMonth(day)}</span>: {kindsPhrase(c)}
                </li>
              ))}
            </ul>
          </details>
        )}
        {perDay.length === 1 && <p className="text-ink-2">{kindsPhrase(perDay[0].counts)}</p>}
        {counts.details > 0 && (
          <p className="text-ink-2">
            פרטים שנוספו: {count(counts.details, 'סימון אחד שכבר שמור מקבל', 'סימונים שכבר שמורים מקבלים')} מקצוע, הערה או יום.
          </p>
        )}
        {review.same > 0 && (
          <p className="text-ink-2">
            {count(review.same, 'סימון אחד כבר שמור', 'סימונים כבר שמורים')} בדיוק כמו בקובץ.
          </p>
        )}
      </div>

      {questions.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl bg-sunk p-3">
          <div className="flex flex-col gap-1">
            <p className="text-lg font-semibold">{headline.join(' · ')}</p>
            <p className="text-ink-2">כל שאלה מתחילה ממה שכבר שמור. בחרו רק מה שרוצים לשנות.</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="secondary" onClick={() => onAll('keep')}>להשאיר הכל כמו באפליקציה</Button>
            <Button variant="secondary" onClick={() => onAll('file')}>לקחת הכל מהקובץ</Button>
          </div>
          <ul className="flex flex-col gap-3">
            {groups.map((g) => (
              <li key={g.key} className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3">
                <p className="flex items-center gap-2 text-lg font-medium">
                  <UserRound size={18} aria-hidden className="text-ink-3" />
                  {g.name}
                </p>
                {g.questions.map((q) => (
                  <div key={q.id} className="border-t border-line pt-3 first-of-type:border-t-0 first-of-type:pt-0">
                    <QuestionRow q={q} value={valueOf(q)} onChange={(a) => onAnswer(q.id, a)} />
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-t border-line bg-surface px-4 py-3 pb-safe sm:-mx-6 sm:px-6">
        <Button size="lg" onClick={onSave} disabled={saving}>
          {saving ? 'שומרים…' : 'שמירה'}
        </Button>
        <Button variant="secondary" size="lg" onClick={onCancel} disabled={saving}>
          ביטול
        </Button>
        <p className="text-[0.95rem] text-ink-2">
          {counts.added > 0 && <>{count(counts.added, 'חדש אחד', 'חדשים')}</>}
          {questions.length > 0 && (
            <>
              {counts.added > 0 && ' · '}
              {changes === 0 ? 'שום דבר שמור לא ישתנה' : count(changes, 'שינוי אחד במה שמור', 'שינויים במה שמור')}
            </>
          )}
        </p>
      </div>
    </div>
  )
}
