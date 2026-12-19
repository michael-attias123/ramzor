import { dayColorsOf } from './dayColor'
import { absences } from './absence'
import { DEFAULT_DAY_RULE } from './status'
import { buildWeekReport, countsPhrase, weekCard, weekDays } from './weekReport'

const W = '2026-11-29'
const marks = [
  { student_id: 'a', color: 'red' as const, day: '2026-11-29', lesson: 1, subject: 'אנגלית', note: 'הפריע' },
  { student_id: 'a', color: 'red' as const, day: '2026-11-29', lesson: 2 },
  { student_id: 'a', color: 'green' as const, day: '2026-11-30', lesson: 1 },
  { student_id: 'b', color: 'green' as const, day: '2026-11-29', lesson: 1 },
  { student_id: 'b', color: 'yellow' as const, day: '2026-11-30', lesson: 1 },
]
const absentRows = [{ student_id: 'b', day: '2026-11-30', lesson: 1, subject: 'ספורט', note: 'איחור' }]
const colorOf = dayColorsOf(marks, DEFAULT_DAY_RULE, new Map())

describe('weekDays', () => {
  it('is Sunday to Friday, and Saturday only when something happened on it', () => {
    expect(weekDays(W, marks)).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'])
    expect(weekDays(W, [{ day: '2026-12-05' }])).toHaveLength(7)
  })
})

describe('buildWeekReport', () => {
  const report = buildWeekReport({
    className: 'ח1',
    startsOn: W,
    students: [
      { id: 'b', name: 'לוי', counts: { red: 0, yellow: 1, green: 1 }, absent: 1, status: 'green', trend: 0 },
      { id: 'a', name: 'כהן', counts: { red: 2, yellow: 0, green: 1 }, absent: 0, status: 'yellow', trend: 1 },
    ],
    marks,
    absent: absentRows,
    colorOf,
  })

  it('a row per student by name, with each day\'s color', () => {
    expect(report.rows.map((r) => r.name)).toEqual(['כהן', 'לוי'])
    expect(report.rows[0].days.slice(0, 2)).toEqual([{ color: 'red', manual: false }, { color: 'green', manual: false }])
    expect(report.rows[0].days[2]).toBeNull()
  })

  it('totals per color by day, marks and status, and absences', () => {
    const red = report.totals.colors.find((c) => c.color === 'red')!
    expect(red.perDay.slice(0, 2)).toEqual([1, 0])
    expect(red.marks).toBe(2)
    expect(report.totals.colors.find((c) => c.color === 'yellow')!.students).toBe(1)
    expect(report.totals.absent).toEqual({ lessons: 1, students: 1 })
  })

  it('lists the week\'s notes, absences\' too', () => {
    expect(report.notes).toEqual([
      { name: 'כהן', day: '2026-11-29', lesson: 1, note: 'הפריע' },
      { name: 'לוי', day: '2026-11-30', lesson: 1, note: 'איחור' },
    ])
  })
})

describe('weekCard', () => {
  it('a student\'s week: the days with something, the summary and the notes', () => {
    const missed = absences(marks, [], absentRows)
    const card = weekCard({
      className: 'ח1',
      name: 'לוי',
      startsOn: W,
      status: 'green',
      trend: -1,
      marks: marks.filter((m) => m.student_id === 'b'),
      absentRows: absentRows.map(({ day, lesson, subject, note }) => ({ day, lesson, subject, note })),
      absentOn: (d) => missed.on('b', d),
      heldOn: (d) => missed.held(d),
      dayColorOf: (d) => colorOf('b', d),
    })
    expect(card.heading).toBe('שבוע \u206629/11–05/12\u2069')
    // Sunday: green in 1, and lesson 2 the class had without him.
    expect(card.days.map((d) => d.label)).toEqual(['א׳ 29/11', 'ב׳ 30/11'])
    expect(card.days[0].items).toEqual([{ lesson: 1, color: 'green' }, { lesson: 2, color: null }])
    expect(card.days[1].dayColor).toBe('yellow')
    expect(card.summary).toBe('1 צהוב · 1 ירוק · 2 חיסורים')
    expect(card.notes).toEqual(['יום שני 30/11 · שיעור 1 · ספורט · איחור'])
    expect(card.text).toBe('לוי · שבוע \u206629/11–05/12\u2069')
  })

  it('says so when there is nothing', () => {
    expect(countsPhrase({ red: 0, yellow: 0, green: 0 }, 0)).toBe('אין סימונים השבוע')
  })
})
