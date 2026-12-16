import { describe, expect, it } from 'vitest'
import {
  assemble,
  fieldsFromValue,
  isCompleteValid,
  pad2,
  precisionOf,
} from './partialDate'

describe('precisionOf', () => {
  it('detects the three valid precisions and empty input', () => {
    expect(precisionOf('')).toBe('none')
    expect(precisionOf('1990')).toBe('year')
    expect(precisionOf('1990-05')).toBe('month')
    expect(precisionOf('2000-02-29')).toBe('day')
  })

  it('does not treat malformed strings as valid precisions', () => {
    expect(precisionOf('19')).toBe('none')
    expect(precisionOf('1990-13')).toBe('none')
    expect(precisionOf('1990-05-32')).toBe('none')
    expect(precisionOf('abcd')).toBe('none')
    expect(precisionOf('1990/05')).toBe('none')
  })
})

describe('assemble', () => {
  it('supports empty and three precisions', () => {
    expect(assemble('none', '1990', '05', '02')).toBe('')
    expect(assemble('year', '1990', '', '')).toBe('1990')
    expect(assemble('month', '1990', '5', '')).toBe('1990-05')
    expect(assemble('day', '1990', '5', '2')).toBe('1990-05-02')
  })

  it('returns partial results when lower parts are missing', () => {
    expect(assemble('year', '', '', '')).toBe('')
    expect(assemble('month', '1990', '', '')).toBe('1990')
    expect(assemble('day', '1990', '05', '')).toBe('1990-05')
    expect(assemble('day', '1990', '', '02')).toBe('1990')
  })

  it('pads month and day with leading zeroes', () => {
    expect(assemble('month', '1990', '1', '')).toBe('1990-01')
    expect(assemble('day', '1990', '1', '2')).toBe('1990-01-02')
    expect(pad2('9')).toBe('09')
    expect(pad2('12')).toBe('12')
  })
})

describe('fieldsFromValue', () => {
  it('lazily splits valid values into editable fields', () => {
    expect(fieldsFromValue('')).toEqual({
      precision: 'none',
      year: '',
      month: '',
      day: '',
    })
    expect(fieldsFromValue('1990')).toEqual({
      precision: 'year',
      year: '1990',
      month: '',
      day: '',
    })
    expect(fieldsFromValue('1990-05')).toEqual({
      precision: 'month',
      year: '1990',
      month: '05',
      day: '',
    })
    expect(fieldsFromValue('2000-02-29')).toEqual({
      precision: 'day',
      year: '2000',
      month: '02',
      day: '29',
    })
  })

  it('keeps malformed non-empty values visible instead of hiding them', () => {
    expect(fieldsFromValue('19')).toEqual({
      precision: 'year',
      year: '19',
      month: '',
      day: '',
    })
    expect(fieldsFromValue('1990-13')).toEqual({
      precision: 'month',
      year: '1990',
      month: '13',
      day: '',
    })
    expect(fieldsFromValue('1990-13-40')).toEqual({
      precision: 'day',
      year: '1990',
      month: '13',
      day: '40',
    })
    expect(fieldsFromValue('abc')).toEqual({
      precision: 'year',
      year: '',
      month: '',
      day: '',
    })
  })
})

describe('isCompleteValid', () => {
  it('accepts empty and valid partial dates, rejects malformed ones', () => {
    expect(isCompleteValid('')).toBe(true)
    expect(isCompleteValid('1990')).toBe(true)
    expect(isCompleteValid('1990-05')).toBe(true)
    expect(isCompleteValid('1990-05-02')).toBe(true)
    expect(isCompleteValid('19')).toBe(false)
    expect(isCompleteValid('1990-13')).toBe(false)
    expect(isCompleteValid('2001-02-29')).toBe(false)
  })
})
