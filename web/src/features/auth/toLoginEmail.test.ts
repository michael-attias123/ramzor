import { toLoginEmail } from './LoginPage'

describe('toLoginEmail', () => {
  it('keeps an English name, lower case', () => {
    expect(toLoginEmail('  Dana ')).toBe('dana@ramzor.local')
    expect(toLoginEmail('dana@school.org')).toBe('dana@school.org')
  })

  it('turns a Hebrew name into ASCII Supabase accepts, the same as scripts/add-teacher.mjs', () => {
    // יהלי in UTF-8: d7 99 d7 94 d7 9c d7 99
    expect(toLoginEmail('יהלי')).toBe('u.d799d794d79cd799@ramzor.local')
    expect(toLoginEmail(' יהלי ')).toBe(toLoginEmail('יהלי'))
    expect(toLoginEmail('יהלי')).toBe(`u.${Buffer.from('יהלי', 'utf8').toString('hex')}@ramzor.local`)
  })
})
