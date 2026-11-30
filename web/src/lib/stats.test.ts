import { partOf, percent, share, studentStats, type StatMark } from './stats'

const m = (color: StatMark['color'], date: string): StatMark => ({ color, date })
const marks = [
  m('red', '2026-11-30'),
  m('green', '2026-11-30'),
  m('green', '2026-11-29'),
  m('yellow', '2026-11-24'),
  m('red', '2026-11-03'),
  m('green', '2026-08-02'),
]

describe('studentStats', () => {
  it('counts only marked lessons in the range', () => {
    const s = studentStats(marks, 'week', '2026-11-30')
    expect(s.total).toBe(4)
    expect(s.counts).toEqual({ red: 1, yellow: 1, green: 2 })
    expect(percent(s.counts, s.total, 'red')).toBe(25)
  })

  it('gives the last week by day, with empty days as no data', () => {
    const s = studentStats(marks, 'week', '2026-11-30')
    expect(s.unit).toBe('day')
    expect(s.points.map((p) => p.from)).toEqual(['2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30'])
    expect(s.points[1].total).toBe(0)
    expect(percent(s.points[1].counts, s.points[1].total, 'red')).toBeNull()
    expect(percent(s.points[6].counts, s.points[6].total, 'red')).toBe(50)
  })

  it('gives longer ranges by week, clipped to the range', () => {
    const s = studentStats(marks, 'month', '2026-11-30')
    expect(s.unit).toBe('week')
    expect(s.total).toBe(5)
    expect(s.points[0].from).toBe('2026-11-01')
    expect(s.points.at(-1)).toMatchObject({ from: '2026-11-29', to: '2026-11-30', total: 3 })
  })

  it('runs all time from the first mark', () => {
    const s = studentStats(marks, 'all', '2026-11-30')
    expect(s.from).toBe('2026-08-02')
    expect(s.total).toBe(6)
    expect(percent(s.counts, s.total, 'green')).toBe(50)
  })

  it('has no data without marks', () => {
    const s = studentStats([], 'all', '2026-11-30')
    expect(s).toMatchObject({ from: null, total: 0, points: [] })
  })
})

describe('absences in the statistics', () => {
  const missed = [
    { date: '2026-11-30', lessons: 2 },
    { date: '2026-11-25', lessons: 1 },
  ]

  it('counts absences apart from the colors, out of the lessons held', () => {
    const s = studentStats(marks, 'week', '2026-11-30', missed)
    expect(s.total).toBe(4)
    expect(s.absent).toBe(3)
    expect(percent(s.counts, s.total, 'red')).toBe(25)
    expect(share(s, 'red')).toBe(25)
    // 3 missed out of 7 held (4 marked + 3 missed).
    expect(share(s, 'absent')).toBeCloseTo((3 / 7) * 100)
    expect(partOf(s, 'absent')).toEqual([3, 7])
  })

  it('a day with only absences has a point, at 100% absent', () => {
    const s = studentStats(marks, 'week', '2026-11-30', missed)
    const wed = s.points.find((p) => p.from === '2026-11-25')!
    expect(wed.total).toBe(0)
    expect(share(wed, 'absent')).toBe(100)
    expect(share(wed, 'red')).toBeNull()
  })

  it('an absence alone starts the all-time range', () => {
    expect(studentStats([], 'all', '2026-11-30', [{ date: '2026-10-01', lessons: 1 }]).from).toBe('2026-10-01')
  })
})
