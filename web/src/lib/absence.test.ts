import { absencePhrase, absences } from './absence'

const m = (student_id: string, day: string | null, lesson: number, week_id = 'w1') => ({ student_id, day, lesson, week_id })

describe('absences', () => {
  it('counts an explicit absence, also next to a color, and marks the lesson held', () => {
    const a = absences(
      [m('dana', '2026-11-29', 1), m('yoav', '2026-11-29', 2)],
      [],
      [m('yoav', '2026-11-29', 1), m('dana', '2026-11-29', 1), m('noa', '2026-11-29', 3)],
    )
    // Lesson 3 took place: Noa's explicit absence says so, so Dana and Yoav missed it too.
    expect(a.held('2026-11-29')).toEqual([1, 2, 3])
    // Yoav: explicit in 1 and unmarked in 1 count once; unmarked in 3.
    expect(a.on('yoav', '2026-11-29')).toEqual([1, 3])
    // Dana was late: yellow and absent in lesson 1.
    expect(a.on('dana', '2026-11-29')).toEqual([1, 2, 3])
    expect(a.total('noa')).toBe(3)
  })

  it('in a week with no-day marks, only explicit absences count', () => {
    const a = absences([m('dana', '2026-11-29', 1), m('yoav', null, 1)], [], [m('yoav', '2026-11-29', 2)])
    expect(a.on('yoav', '2026-11-29')).toEqual([2])
    expect(a.on('noa', '2026-11-29')).toEqual([])
  })

  it('counts a lesson the class had and the student has no mark in', () => {
    const a = absences([m('dana', '2026-11-29', 1), m('dana', '2026-11-29', 2), m('yoav', '2026-11-29', 1)])
    expect(a.held('2026-11-29')).toEqual([1, 2])
    expect(a.on('yoav', '2026-11-29')).toEqual([2])
    expect(a.on('dana', '2026-11-29')).toEqual([])
  })

  it('a lesson nobody was marked in is nobody\'s absence', () => {
    const a = absences([m('dana', '2026-11-29', 1), m('yoav', '2026-11-29', 1)])
    expect(a.on('yoav', '2026-11-29')).toEqual([])
    expect(a.held('2026-11-30')).toEqual([])
    expect(a.on('yoav', '2026-11-30')).toEqual([])
  })

  it('a student with no marks at all that day missed every lesson held', () => {
    const a = absences([m('dana', '2026-11-29', 1), m('dana', '2026-11-29', 3), m('dana', '2026-11-30', 2)])
    expect(a.on('noa', '2026-11-29')).toEqual([1, 3])
    expect(a.total('noa')).toBe(3)
    expect(a.total('dana')).toBe(0)
  })

  it('leaves out a week whose files had lessons without a day', () => {
    const a = absences([m('dana', '2026-11-29', 1), m('yoav', null, 1), m('dana', '2026-12-06', 1, 'w2')])
    expect(a.on('yoav', '2026-11-29')).toEqual([])
    expect(a.on('yoav', '2026-12-06')).toEqual([1])
  })
})

describe('absencePhrase', () => {
  it('names the lessons, or the whole day', () => {
    expect(absencePhrase([], [1, 2])).toBe('')
    expect(absencePhrase([3], [1, 2, 3])).toBe('חיסור בשיעור 3')
    expect(absencePhrase([3, 5], [1, 3, 5])).toBe('חיסור בשיעורים 3, 5')
    expect(absencePhrase([1, 2], [1, 2])).toBe('חיסור בכל השיעורים')
  })
})
