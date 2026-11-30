import { DEFAULT_THRESHOLDS as T, countMarks, statusOf, trend } from './status'

describe('statusOf', () => {
  it('is red from red_min_red red marks', () => {
    expect(statusOf({ green: 9, yellow: 0, red: 3 }, T)).toBe('red')
    expect(statusOf({ green: 0, yellow: 0, red: 2 }, T)).toBe('yellow')
  })
  it('is yellow from yellow_min_red red or yellow_min_yellow yellow marks', () => {
    expect(statusOf({ green: 0, yellow: 0, red: 1 }, T)).toBe('yellow')
    expect(statusOf({ green: 0, yellow: 2, red: 0 }, T)).toBe('yellow')
    expect(statusOf({ green: 0, yellow: 1, red: 0 }, T)).toBe('green')
  })
  it('is green with no marks', () => {
    expect(statusOf({ green: 0, yellow: 0, red: 0 }, T)).toBe('green')
  })
  it('follows changed thresholds', () => {
    const strict = { red_min_red: 1, yellow_min_red: 1, yellow_min_yellow: 1 }
    expect(statusOf({ green: 0, yellow: 0, red: 1 }, strict)).toBe('red')
    expect(statusOf({ green: 0, yellow: 1, red: 0 }, strict)).toBe('yellow')
    const lenient = { red_min_red: 5, yellow_min_red: 3, yellow_min_yellow: 4 }
    expect(statusOf({ green: 0, yellow: 3, red: 2 }, lenient)).toBe('green')
  })
})

describe('trend', () => {
  it('compares with last week', () => {
    expect(trend('green', 'red')).toBe(-1)
    expect(trend('red', 'yellow')).toBe(1)
    expect(trend('yellow', 'yellow')).toBe(0)
    expect(trend('red', undefined)).toBe(0)
  })
})

describe('countMarks', () => {
  it('counts per student and color', () => {
    const c = countMarks([
      { student_id: 'a', color: 'red' },
      { student_id: 'a', color: 'red' },
      { student_id: 'b', color: 'green' },
    ])
    expect(c.get('a')).toEqual({ green: 0, yellow: 0, red: 2 })
    expect(c.get('b')).toEqual({ green: 1, yellow: 0, red: 0 })
  })
})
