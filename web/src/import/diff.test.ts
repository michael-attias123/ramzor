import { addedByDay, defaultAnswer, diff, resolve, reviewCounts, type Match } from './diff'
import type { SavedMark } from '@/features/class/api'
import type { MarkKind, ParsedMark, ParsedWeek } from './types'

const W1 = 'week-1'
const weekStarts = new Map([[W1, '2026-11-29']])
const DANA = { nationalId: '111111111', fullName: 'כהן דנה' }
const YOAV = { nationalId: '222222222', fullName: 'לוי יואב' }
const matches = new Map<string, Match>([
  ['111111111', { studentId: 'dana', fullName: 'כהן דנה' }],
  ['222222222', { studentId: 'yoav', fullName: 'לוי יואב' }],
])

let nextId = 1
const saved = (student_id: string, color: MarkKind, day: string | null, lesson: number, extra: Partial<SavedMark> = {}): SavedMark => ({
  id: nextId++,
  week_id: W1,
  student_id,
  color,
  day,
  lesson,
  source: 'file',
  ...extra,
})
const mark = (who: { nationalId: string }, color: MarkKind, day: string | null, lesson: number, extra: Partial<ParsedMark> = {}): ParsedMark => ({
  nationalId: who.nationalId,
  color,
  day,
  lesson,
  ...extra,
})
const events = (marks: ParsedMark[], students = [DANA, YOAV]): ParsedWeek => ({
  className: 'יא2',
  startsOn: '2026-11-29',
  endsOn: '2026-12-05',
  colors: ['green', 'yellow', 'red'],
  kinds: ['green', 'yellow', 'red', 'absent'],
  events: true,
  students,
  marks,
  undated: [],
})

describe('diff', () => {
  it('adds what is new and asks nothing', () => {
    const r = diff(events([mark(DANA, 'red', '2026-12-01', 2), mark(DANA, 'absent', '2026-12-01', 2), mark(YOAV, 'green', '2026-12-01', 1)]), matches, [], weekStarts)
    expect(r.added).toHaveLength(3)
    expect(r.questions).toEqual([])
    expect(addedByDay(r)).toEqual([{ day: '2026-12-01', counts: { red: 1, absent: 1, green: 1 } }])
    const plan = resolve(events([]), r, {})
    expect(plan.add).toHaveLength(3)
    expect(plan.remove).toEqual([])
  })

  it('the same mark again is nothing to do; new details fill in without a question', () => {
    const a = saved('dana', 'red', '2026-12-01', 2)
    const b = saved('yoav', 'green', '2026-12-01', 1, { source: 'app' })
    const r = diff(events([mark(DANA, 'red', '2026-12-01', 2), mark(YOAV, 'green', '2026-12-01', 1, { subject: 'אנגלית', note: 'עזר לחבר' })]), matches, [a, b], weekStarts)
    expect(r.same).toBe(1)
    expect(r.questions).toEqual([])
    expect(r.details.map((d) => d.saved.id)).toEqual([b.id])
    const plan = resolve(events([]), r, {})
    expect(plan.replace).toEqual([{ id: b.id, expect: 'green', color: 'green', subject: 'אנגלית', teacher: null, topic: null, justification: null, note: 'עזר לחבר' }])
    expect(plan.add).toEqual([])
  })

  it('a different color is a question that keeps the saved color by default', () => {
    const app = saved('dana', 'green', '2026-12-01', 2, { source: 'app' })
    const r = diff(events([mark(DANA, 'red', '2026-12-01', 2)]), matches, [app], weekStarts)
    expect(r.questions).toHaveLength(1)
    const q = r.questions[0]
    expect(q).toMatchObject({ kind: 'color', saved: app, options: ['red'], inFile: false })
    expect(defaultAnswer(q)).toBe('keep')
    // No answer: nothing saved changes.
    const kept = resolve(events([]), r, {})
    expect([kept.add, kept.replace, kept.remove]).toEqual([[], [], []])
    // Taking the file's color replaces exactly that row, expecting green.
    const taken = resolve(events([]), r, { [q.id]: 'red' })
    expect(taken.replace).toMatchObject([{ id: app.id, expect: 'green', color: 'red' }])
  })

  it('asks about a saved mark the file lacks, only on its days and kinds; keeping is the default', () => {
    const lacking = saved('yoav', 'yellow', '2026-12-01', 4)
    const otherDay = saved('yoav', 'red', '2026-11-30', 1)
    const r = diff(events([mark(DANA, 'red', '2026-12-01', 2)]), matches, [lacking, otherDay], weekStarts)
    expect(r.questions).toMatchObject([{ kind: 'missing', saved: lacking }])
    expect(resolve(events([]), r, {}).remove).toEqual([])
    expect(resolve(events([]), r, { [r.questions[0].id]: 'delete' }).remove).toEqual([{ id: lacking.id, expect: 'yellow' }])
  })

  it('a red file asks only about saved reds, not the other colors of its day', () => {
    const red: ParsedWeek = { ...events([mark(DANA, 'red', '2026-11-29', 2)]), kinds: undefined, events: undefined, colors: ['red'] }
    const r = diff(red, matches, [saved('yoav', 'green', '2026-11-29', 1), saved('yoav', 'red', '2026-11-29', 3)], weekStarts)
    expect(r.questions).toMatchObject([{ kind: 'missing', saved: { color: 'red' } }])
  })

  it('two colors for one lesson inside the file: pick one, red first by default', () => {
    const r = diff(events([mark(DANA, 'yellow', '2026-12-02', 6), mark(DANA, 'red', '2026-12-02', 6)]), matches, [], weekStarts)
    expect(r.questions).toMatchObject([{ kind: 'color', saved: null, options: ['red', 'yellow'], inFile: true }])
    expect(defaultAnswer(r.questions[0])).toBe('red')
    expect(resolve(events([]), r, { [r.questions[0].id]: 'yellow' }).add).toMatchObject([{ color: 'yellow', day: '2026-12-02', lesson: 6 }])
  })

  it('does not ask again about two colors in the file when one of them is saved', () => {
    const r = diff(events([mark(DANA, 'yellow', '2026-12-02', 6), mark(DANA, 'red', '2026-12-02', 6)]), matches, [saved('dana', 'yellow', '2026-12-02', 6)], weekStarts)
    expect(r.questions).toEqual([])
    expect(r.same).toBe(1)
  })

  it('an absence and a color in one lesson are two marks, not a conflict', () => {
    const r = diff(events([mark(DANA, 'absent', '2026-11-29', 1), mark(DANA, 'yellow', '2026-11-29', 1)]), matches, [saved('dana', 'yellow', '2026-11-29', 1)], weekStarts)
    expect(r.questions).toEqual([])
    expect(r.added.map((a) => a.mark.color)).toEqual(['absent'])
    expect(r.same).toBe(1)
  })

  it('asks about a changed name, keeping the saved one by default', () => {
    const r = diff(events([], [{ ...DANA, fullName: 'כהן דנה מאיה' }]), matches, [], weekStarts)
    expect(r.questions).toMatchObject([{ kind: 'name', current: 'כהן דנה', file: 'כהן דנה מאיה' }])
    expect(resolve(events([]), r, {}).names).toEqual([])
    expect(resolve(events([]), r, { [r.questions[0].id]: 'file' }).names).toEqual([{ national_id: DANA.nationalId, full_name: 'כהן דנה מאיה' }])
  })

  it('gives a saved no-day mark its day, without a question', () => {
    const old = saved('dana', 'green', null, 3)
    const r = diff(events([mark(DANA, 'green', '2026-11-30', 3)]), matches, [old], weekStarts)
    expect(r.questions).toEqual([])
    expect(r.added).toEqual([])
    expect(r.dated).toHaveLength(1)
    const plan = resolve(events([]), r, {})
    expect(plan.remove).toEqual([{ id: old.id, expect: 'green' }])
    expect(plan.add).toMatchObject([{ color: 'green', day: '2026-11-30', lesson: 3 }])
    expect(reviewCounts(r)).toMatchObject({ added: 0, conflicts: 0, details: 1 })
  })

  it('a no-day file mark that a saved dated mark already holds is the same mark', () => {
    const green: ParsedWeek = { ...events([mark(DANA, 'green', null, 3)]), kinds: undefined, events: undefined, colors: ['green'] }
    const r = diff(green, matches, [saved('dana', 'green', '2026-11-30', 3)], weekStarts)
    expect(r).toMatchObject({ same: 1, added: [], questions: [] })
  })

  it('a student not saved yet has only new marks', () => {
    const noa = { nationalId: '333333333', fullName: 'נועה' }
    const r = diff(events([mark(noa, 'red', '2026-12-01', 1)], [noa]), matches, [saved('dana', 'red', '2026-12-01', 1)], weekStarts)
    expect(r.added).toMatchObject([{ studentId: 'new:333333333', name: 'נועה' }])
    // Dana's red on a covered day is not in the file: asked, not deleted.
    expect(r.questions).toMatchObject([{ kind: 'missing' }])
  })

  it('groups an event file over several weeks by each mark\'s week', () => {
    const r = diff(events([mark(DANA, 'red', '2026-11-26', 1), mark(DANA, 'red', '2026-12-01', 1)]), matches, [], weekStarts)
    expect(r.weeks).toEqual(['2026-11-22', '2026-11-29'])
    expect(resolve(events([mark(DANA, 'red', '2026-11-26', 1)]), r, {}).weeks).toEqual(['2026-11-22', '2026-11-29'])
  })
})
