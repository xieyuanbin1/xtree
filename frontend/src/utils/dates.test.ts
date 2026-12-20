import { describe, expect, it } from 'vitest'
import { Lunar, LunarYear } from 'lunar-javascript'
import { calcAgeText, comparePartialDates, isValidPartialDate } from './dates'

function dateOfLunar(year: number, month: number, day: number): Date {
  const ymd = Lunar.fromYmd(year, month, day).getSolar().toYmd()
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function dayBefore(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1)
}

function toYmd(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${m}-${d}`
}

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

  it('keeps solar behavior with explicit calendar parameters', () => {
    expect(calcAgeText('1990-12-16', null, false, now, 'solar', false)).toBe('36岁')
  })
})

describe('calcAgeText lunar', () => {
  const now = dateOfLunar(2026, 11, 12)
  const lunarBirth = '2020-04-01'

  it('computes lunar age before and on the lunar birthday', () => {
    expect(LunarYear.fromYear(2026).getLeapMonth()).toBe(0)
    const birthday = dateOfLunar(2026, 4, 1)
    expect(calcAgeText(lunarBirth, null, false, dayBefore(birthday), 'lunar', false)).toBe('5岁')
    expect(calcAgeText(lunarBirth, null, false, birthday, 'lunar', false)).toBe('6岁')
  })

  it('uses the leap month when present in the reference year', () => {
    const leapBirth = '1990-05-08'
    expect(LunarYear.fromYear(2028).getLeapMonth()).toBe(5)
    const leapBirthday = dateOfLunar(2028, -5, 8)
    expect(calcAgeText(leapBirth, null, false, dayBefore(leapBirthday), 'lunar', true)).toBe('37岁')
    expect(calcAgeText(leapBirth, null, false, leapBirthday, 'lunar', true)).toBe('38岁')

    // Regular month 5 precedes the same-number leap month, so the birthday has not passed.
    const regularMonth5 = dateOfLunar(2028, 5, 8)
    expect(calcAgeText(leapBirth, null, false, regularMonth5, 'lunar', true)).toBe('37岁')
  })

  it('falls back to the regular month when the reference year lacks the leap month', () => {
    const leapBirth = '1990-05-08'
    expect(LunarYear.fromYear(2026).getLeapMonth()).toBe(0)
    const fallbackBirthday = dateOfLunar(2026, 5, 8)
    expect(
      calcAgeText(leapBirth, null, false, dayBefore(fallbackBirthday), 'lunar', true),
    ).toBe('35岁')
    expect(calcAgeText(leapBirth, null, false, fallbackBirthday, 'lunar', true)).toBe('36岁')
  })

  it('clamps day 30 to the last day when the reference month has 29 days', () => {
    expect(LunarYear.fromYear(2020).getMonth(4)?.getDayCount()).toBe(30)
    expect(LunarYear.fromYear(2026).getMonth(4)?.getDayCount()).toBe(29)
    const birthday = dateOfLunar(2026, 4, 29)
    expect(
      calcAgeText('2020-04-30', null, false, dayBefore(birthday), 'lunar', false),
    ).toBe('5岁')
    expect(
      calcAgeText('2020-04-30', null, false, birthday, 'lunar', false),
    ).toBe('6岁')
  })

  it('uses the death date as reference for deceased persons', () => {
    expect(LunarYear.fromYear(2025).getLeapMonth()).toBe(6)
    const deathBirthday = dateOfLunar(2025, 4, 1)
    expect(
      calcAgeText(lunarBirth, toYmd(dayBefore(deathBirthday)), true, now, 'lunar', true),
    ).toBe('享年 4 岁')
    expect(
      calcAgeText(lunarBirth, toYmd(deathBirthday), true, now, 'lunar', true),
    ).toBe('享年 5 岁')
    expect(
      calcAgeText(lunarBirth, toYmd(deathBirthday), true, new Date(2030, 0, 1), 'lunar', true),
    ).toBe('享年 5 岁')
    expect(calcAgeText(lunarBirth, '2025-04', true, now, 'lunar', true)).toBe('—')
    expect(calcAgeText(lunarBirth, null, true, now, 'lunar', true)).toBe('—')
    expect(calcAgeText(lunarBirth, '2025-02-30', true, now, 'lunar', true)).toBe('—')
  })

  it('returns dash for partial, invalid or future lunar dates', () => {
    expect(calcAgeText('2020', null, false, now, 'lunar', false)).toBe('—')
    expect(calcAgeText('2020-04', null, false, now, 'lunar', false)).toBe('—')
    expect(calcAgeText('2020-05-01', null, false, now, 'lunar', true)).toBe('—')
    expect(calcAgeText('2024-01-30', null, false, now, 'lunar', false)).toBe('—')
    expect(calcAgeText('0000-01-01', null, false, now, 'lunar', false)).toBe('—')
    expect(calcAgeText(null, null, false, now, 'lunar', false)).toBe('—')
    expect(calcAgeText('2026-12-01', null, false, now, 'lunar', false)).toBe('—')
  })
})
