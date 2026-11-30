import { weekSummary } from './summary'

describe('weekSummary', () => {
  it('says when all red marks were on one day', () => {
    const m = [2, 4, 5].map((lesson) => ({ color: 'red' as const, day: '2026-11-29', lesson }))
    expect(weekSummary(m)).toBe('השבוע: 3 סימונים אדומים, כולם ביום ראשון בשיעורים 2, 4 ו־5.')
  })
  it('lists several days and the other colors', () => {
    expect(
      weekSummary([
        { color: 'red', day: '2026-12-01', lesson: 3 },
        { color: 'red', day: '2026-11-29', lesson: 1 },
        { color: 'green', day: null, lesson: 1 },
        { color: 'yellow', day: null, lesson: 2 },
        { color: 'green', day: null, lesson: 4 },
      ]),
    ).toBe('השבוע: 2 סימונים אדומים: ביום ראשון (שיעור 1) וביום שלישי (שיעור 3). וגם סימון צהוב אחד ו־2 סימונים ירוקים.')
  })
  it('handles a single mark and an empty week', () => {
    expect(weekSummary([{ color: 'red', day: '2026-11-30', lesson: 0 }])).toBe(
      'השבוע: סימון אדום אחד, ביום שני בשיעור 0.',
    )
    expect(weekSummary([{ color: 'green', day: null, lesson: 2 }])).toBe('השבוע: סימון ירוק אחד.')
    expect(weekSummary([])).toBe('השבוע אין סימונים.')
  })
})
