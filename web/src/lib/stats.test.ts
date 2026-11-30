import { percent, studentStats, type StatMark } from './stats'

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
