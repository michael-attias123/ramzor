import { dayCard } from './dayCard'

const base = { className: 'ח1', name: 'כהן דנה', day: '2026-11-24', held: [1, 2, 3, 4], dayColor: null }

describe('dayCard', () => {
  it('puts marks and absences in lesson order, with a summary line', () => {
    const card = dayCard({
      ...base,
      marks: [
        { color: 'green', lesson: 4 },
        { color: 'red', lesson: 1 },
        { color: 'green', lesson: 2 },
      ],
      absent: [3],
      dayColor: { color: 'yellow', manual: false },
    })
    expect(card.heading).toBe('יום שלישי 24/11')
    expect(card.items).toEqual([
      { lesson: 1, color: 'red' },
      { lesson: 2, color: 'green' },
      { lesson: 3, color: null },
      { lesson: 4, color: 'green' },
    ])
    expect(card.summary).toBe('1 אדום · 2 ירוק · חיסור אחד')
    expect(card.dayColor).toBe('yellow')
    expect(card.text).toBe('כהן דנה · יום שלישי 24/11')
  })

  it('a whole day missed is one line, not a chip per lesson', () => {
    const card = dayCard({ ...base, marks: [], absent: [1, 2, 3, 4] })
    expect(card.allDayAbsent).toBe(true)
    expect(card.items).toEqual([])
    expect(card.summary).toBe('חיסור כל היום')
  })

  it('a day with nothing says so', () => {
    expect(dayCard({ ...base, held: [], marks: [], absent: [] }).summary).toBe('אין סימונים ביום הזה')
  })
})
