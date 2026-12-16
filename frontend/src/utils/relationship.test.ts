import { describe, expect, it } from 'vitest'
import { roleForGender, validateSpouseDates } from './relationship'

describe('roleForGender', () => {
  it('preselects father/mother from known gender', () => {
    expect(roleForGender('male')).toBe('father')
    expect(roleForGender('female')).toBe('mother')
  })

  it('leaves role empty for unknown or missing gender', () => {
    expect(roleForGender('unknown')).toBe('')
    expect(roleForGender(undefined)).toBe('')
  })
})

describe('validateSpouseDates', () => {
  it('allows empty optional dates and valid partial dates', () => {
    expect(validateSpouseDates('', '', false)).toBeNull()
    expect(validateSpouseDates('1990', '', false)).toBeNull()
    expect(validateSpouseDates('1990-05', '1995-06', true)).toBeNull()
  })

  it('rejects malformed marriage dates', () => {
    expect(validateSpouseDates('19', '', false)).toBe('结婚日期格式不正确')
    expect(validateSpouseDates('1990-13', '', false)).toBe('结婚日期格式不正确')
  })

  it('validates divorce date only when divorced, allowing it to stay empty', () => {
    expect(validateSpouseDates('1990', '', true)).toBeNull()
    expect(validateSpouseDates('1990', '19', false)).toBeNull()
    expect(validateSpouseDates('1990', '19', true)).toBe('离婚日期格式不正确')
    expect(validateSpouseDates('1990', '1995-13', true)).toBe('离婚日期格式不正确')
    expect(validateSpouseDates('1990-13', '', true)).toBe('结婚日期格式不正确')
  })

  it('rejects divorce date earlier than marriage date', () => {
    expect(validateSpouseDates('1990-05', '1990-04', true)).toBe(
      '离婚日期不能早于结婚日期',
    )
    expect(validateSpouseDates('1990-05', '1990-05', true)).toBeNull()
    expect(validateSpouseDates('1990', '1989', true)).toBe(
      '离婚日期不能早于结婚日期',
    )
  })
})
