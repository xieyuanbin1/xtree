import { describe, expect, it } from 'vitest'
import { calcAgeText, comparePartialDates, isValidPartialDate } from './dates'

describe('isValidPartialDate', () => {
  it('accepts three precisions and rejects invalid calendar dates', () => {
    expect(isValidPartialDate('1990')).toBe(true)
    expect(isValidPartialDate('1990-05')).toBe(true)
    expect(isValidPartialDate('2000-02-29')).toBe(true)
    expect(isValidPartialDate('1990-02-30')).toBe(false)
    expect(isValidPartialDate('2001-02-29')).toBe(false)
    expect(isValidPartialDate('1990-13')).toBe(false)
    expect(isValidPartialDate('')).toBe(false)
  })
})

describe('comparePartialDates', () => {
  it('compares only known precision', () => {
    expect(comparePartialDates('1990-06', '1990-05')).toBe(1)
    expect(comparePartialDates('1990', '1990-05')).toBe(0)
    expect(comparePartialDates('1990-05-02', '1990-05-01')).toBe(1)
  })
})

describe('calcAgeText', () => {
  const now = new Date(2026, 11, 16)

  it('computes living age in full years', () => {
    expect(calcAgeText('1990-12-16', null, false, now)).toBe('36岁')
    expect(calcAgeText('1990-12-17', null, false, now)).toBe('35岁')
  })

  it('handles feb 29 birthday on feb 28 in non-leap years', () => {
    expect(calcAgeText('2000-02-29', null, false, new Date(2026, 1, 27))).toBe('25岁')
    expect(calcAgeText('2000-02-29', null, false, new Date(2026, 1, 28))).toBe('26岁')
  })

  it('computes deceased age at death', () => {
    expect(calcAgeText('1940-01-01', '2020-01-01', true, now)).toBe('享年 80 岁')
    expect(calcAgeText('1940-01-01', '2019-12-31', true, now)).toBe('享年 79 岁')
  })

  it('shows dash for missing or partial dates', () => {
    expect(calcAgeText(null, null, false, now)).toBe('—')
    expect(calcAgeText('1990', null, false, now)).toBe('—')
    expect(calcAgeText('1990-05', null, false, now)).toBe('—')
    expect(calcAgeText('1990-05-01', null, true, now)).toBe('—')
    expect(calcAgeText('1990-05-01', '2020', true, now)).toBe('—')
  })
})
