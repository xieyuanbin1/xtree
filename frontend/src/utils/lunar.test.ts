import { describe, expect, it } from 'vitest'
import { Lunar } from 'lunar-javascript'
import {
  LUNAR_DAY_NAMES,
  LUNAR_MONTH_NAMES,
  formatBirthDateDisplay,
  formatLunarDay,
  formatLunarMonth,
  getLunarLeapMonth,
  getLunarMonthDayCount,
  isValidBirthDate,
  isValidLunarPartialDate,
  lunarToSolar,
  parseLunarDate,
  solarToLunar,
} from './lunar'

const SOLAR_2020_LEAP4_1 = '2020-05-23'
const SOLAR_1990_LEAP5_8 = '1990-06-30'

function dateOfLunar(year: number, month: number, day: number): Date {
  const ymd = Lunar.fromYmd(year, month, day).getSolar().toYmd()
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(y, m - 1, d)
}

describe('known conversions', () => {
  it('converts known solar and lunar dates both ways', () => {
    expect(lunarToSolar('2020-04-01', true)).toBe(SOLAR_2020_LEAP4_1)
    expect(lunarToSolar('2024-01-01')).toBe('2024-02-10')
    expect(lunarToSolar('1990-05-08', true)).toBe(SOLAR_1990_LEAP5_8)

    expect(solarToLunar(SOLAR_2020_LEAP4_1)).toEqual({
      date: '2020-04-01',
      leap: true,
    })
    expect(solarToLunar('2024-02-10')).toEqual({ date: '2024-01-01', leap: false })
    expect(solarToLunar(SOLAR_1990_LEAP5_8)).toEqual({ date: '1990-05-08', leap: true })
  })

  it('round-trips valid lunar dates across normal and leap months', () => {
    const cases: Array<[string, boolean]> = [
      ['2020-04-30', false],
      ['2020-04-01', true],
      ['2024-02-30', false],
      ['2024-01-29', false],
    ]
    for (const [date, leap] of cases) {
      const solar = lunarToSolar(date, leap)
      expect(solar).not.toBeNull()
      expect(solarToLunar(solar!)).toEqual({ date, leap })
    }
  })
})

describe('lunar names', () => {
  it('uses 正月..冬月/腊月 and 初一..三十', () => {
    expect(LUNAR_MONTH_NAMES).toHaveLength(12)
    expect(LUNAR_DAY_NAMES).toHaveLength(30)
    expect(formatLunarMonth(1)).toBe('正月')
    expect(formatLunarMonth(4)).toBe('四月')
    expect(formatLunarMonth(11)).toBe('冬月')
    expect(formatLunarMonth(12)).toBe('腊月')
    expect(formatLunarMonth(4, true)).toBe('闰四月')
    expect(formatLunarMonth(0)).toBe('')
    expect(formatLunarMonth(13)).toBe('')

    expect(formatLunarDay(1)).toBe('初一')
    expect(formatLunarDay(10)).toBe('初十')
    expect(formatLunarDay(20)).toBe('二十')
    expect(formatLunarDay(21)).toBe('廿一')
    expect(formatLunarDay(30)).toBe('三十')
    expect(formatLunarDay(0)).toBe('')
    expect(formatLunarDay(31)).toBe('')
  })
})

describe('parseLunarDate', () => {
  it('parses three precisions and rejects malformed input', () => {
    expect(parseLunarDate('2020', false)).toEqual({
      year: 2020,
      month: 0,
      day: 0,
      precision: 'year',
      leap: false,
    })
    expect(parseLunarDate('2020-04', true)).toEqual({
      year: 2020,
      month: 4,
      day: 0,
      precision: 'month',
      leap: true,
    })
    expect(parseLunarDate('2020-04-01', true)).toEqual({
      year: 2020,
      month: 4,
      day: 1,
      precision: 'day',
      leap: true,
    })
    expect(parseLunarDate('2020', true)).toBeNull()
    expect(parseLunarDate('2020-4-1', false)).toBeNull()
    expect(parseLunarDate('2020-13', false)).toBeNull()
    expect(parseLunarDate('2020-01-31', false)).toBeNull()
    expect(parseLunarDate('0000', false)).toBeNull()
    expect(parseLunarDate('', false)).toBeNull()
  })
})

describe('lunar conversions validation', () => {
  it('rejects invalid leap months, small-month day 30 and bad ranges safely', () => {
    expect(lunarToSolar('2020-05-01', true)).toBeNull()
    expect(lunarToSolar('2020-04-30', true)).toBeNull()
    expect(lunarToSolar('2024-01-30')).toBeNull()
    expect(lunarToSolar('2020-04-30')).not.toBeNull()
    expect(lunarToSolar('2020')).toBeNull()
    expect(lunarToSolar('2020-04')).toBeNull()
    expect(lunarToSolar('0000-01-01')).toBeNull()
    expect(lunarToSolar('10000-01-01')).toBeNull()
    expect(lunarToSolar('not-a-date')).toBeNull()

    expect(solarToLunar('2024-02-30')).toBeNull()
    expect(solarToLunar('2024-02')).toBeNull()
    expect(solarToLunar('0001-01-01')).toBeNull()
    expect(solarToLunar('')).toBeNull()
  })

  it('exposes leap month and day count helpers safely', () => {
    expect(getLunarLeapMonth(2020)).toBe(4)
    expect(getLunarLeapMonth(2024)).toBe(0)
    expect(getLunarLeapMonth(0)).toBeNull()
    expect(getLunarMonthDayCount(2020, 4)).toBe(30)
    expect(getLunarMonthDayCount(2020, 4, true)).toBe(29)
    expect(getLunarMonthDayCount(2020, 5, true)).toBeNull()
    expect(getLunarMonthDayCount(2024, 1)).toBe(29)
    expect(getLunarMonthDayCount(2024, 13)).toBeNull()
    expect(getLunarMonthDayCount(0, 1)).toBeNull()
  })
})

describe('isValidLunarPartialDate', () => {
  const now = dateOfLunar(2026, 11, 12)

  it('validates precisions, actual day counts and future dates', () => {
    expect(solarToLunar('2026-12-20')).toEqual({ date: '2026-11-12', leap: false })
    expect(isValidLunarPartialDate('2026', false, now)).toBe(true)
    expect(isValidLunarPartialDate('2027', false, now)).toBe(false)
    expect(isValidLunarPartialDate('2026-11', false, now)).toBe(true)
    expect(isValidLunarPartialDate('2026-12', false, now)).toBe(false)
    expect(isValidLunarPartialDate('2026-11-12', false, now)).toBe(true)
    expect(isValidLunarPartialDate('2026-11-13', false, now)).toBe(false)

    expect(getLunarMonthDayCount(2026, 10)).toBe(30)
    expect(getLunarMonthDayCount(2026, 2)).toBe(29)
    expect(isValidLunarPartialDate('2026-10-30', false, now)).toBe(true)
    expect(isValidLunarPartialDate('2026-02-30', false, now)).toBe(false)
  })

  it('validates leap months and their day counts', () => {
    expect(isValidLunarPartialDate('2020', true, now)).toBe(false)
    expect(isValidLunarPartialDate('2020-04', true, now)).toBe(true)
    expect(isValidLunarPartialDate('2020-05', true, now)).toBe(false)
    expect(isValidLunarPartialDate('2020-04-29', true, now)).toBe(true)
    expect(isValidLunarPartialDate('2020-04-30', true, now)).toBe(false)
    expect(isValidLunarPartialDate('2020-04-01', true, now)).toBe(true)
  })

  it('orders regular month before the same-number leap month', () => {
    const leapNow = dateOfLunar(2020, -4, 1)
    expect(isValidLunarPartialDate('2020-04', false, leapNow)).toBe(true)
    expect(isValidLunarPartialDate('2020-04', true, leapNow)).toBe(true)
    expect(isValidLunarPartialDate('2020-05', false, leapNow)).toBe(false)
    expect(isValidLunarPartialDate('2020-04-01', true, leapNow)).toBe(true)
    expect(isValidLunarPartialDate('2020-04-02', true, leapNow)).toBe(false)

    const regularNow = dateOfLunar(2020, 4, 15)
    expect(isValidLunarPartialDate('2020-04', true, regularNow)).toBe(false)
    expect(isValidLunarPartialDate('2020-04-01', true, regularNow)).toBe(false)
  })

  it('rejects invalid formats and out-of-range dates', () => {
    expect(isValidLunarPartialDate('', false, now)).toBe(false)
    expect(isValidLunarPartialDate('2020-4-1', false, now)).toBe(false)
    expect(isValidLunarPartialDate('2020-13', false, now)).toBe(false)
    expect(isValidLunarPartialDate('2020-01-31', false, now)).toBe(false)
    expect(isValidLunarPartialDate('0000-01-01', false, now)).toBe(false)
  })
})

describe('isValidBirthDate', () => {
  const now = dateOfLunar(2026, 11, 12)

  it('accepts empty dates only without leap flag and validates by calendar', () => {
    expect(isValidBirthDate('', 'solar', false, now)).toBe(true)
    expect(isValidBirthDate('', 'lunar', false, now)).toBe(true)
    expect(isValidBirthDate('', 'solar', true, now)).toBe(false)
    expect(isValidBirthDate('', 'lunar', true, now)).toBe(false)

    expect(isValidBirthDate(SOLAR_2020_LEAP4_1, 'solar', false, now)).toBe(true)
    expect(isValidBirthDate('2020-02-30', 'solar', false, now)).toBe(false)
    expect(isValidBirthDate(SOLAR_2020_LEAP4_1, 'solar', true, now)).toBe(false)

    expect(isValidBirthDate('2020-04-01', 'lunar', true, now)).toBe(true)
    expect(isValidBirthDate('2020-05-01', 'lunar', true, now)).toBe(false)
    expect(isValidBirthDate('2020-01-30', 'lunar', false, now)).toBe(false)
    expect(isValidBirthDate('2026-12', 'lunar', false, now)).toBe(false)
  })
})

describe('formatBirthDateDisplay', () => {
  it('returns solar values as-is and empty values as dash', () => {
    expect(formatBirthDateDisplay({ birthDate: null, birthCalendar: 'solar' })).toBe('—')
    expect(formatBirthDateDisplay({ birthDate: '', birthCalendar: 'lunar' })).toBe('—')
    expect(
      formatBirthDateDisplay({
        birthDate: '1990-05-27',
        birthCalendar: 'solar',
        birthLeapMonth: false,
      }),
    ).toBe('1990-05-27')
  })

  it('formats lunar dates without fabricating solar dates for partial precision', () => {
    expect(formatBirthDateDisplay({ birthDate: '1990', birthCalendar: 'lunar' })).toBe(
      '农历 1990年',
    )
    expect(formatBirthDateDisplay({ birthDate: '1990-05', birthCalendar: 'lunar' })).toBe(
      '农历 1990年 五月',
    )
    expect(
      formatBirthDateDisplay({
        birthDate: '2020-04',
        birthCalendar: 'lunar',
        birthLeapMonth: true,
      }),
    ).toBe('农历 2020年 闰四月')
    expect(
      formatBirthDateDisplay({
        birthDate: '2020-04-01',
        birthCalendar: 'lunar',
        birthLeapMonth: true,
      }),
    ).toBe(`农历 2020年 闰四月 初一（公历 ${SOLAR_2020_LEAP4_1}）`)
    expect(
      formatBirthDateDisplay({
        birthDate: '2024-01-01',
        birthCalendar: 'lunar',
        birthLeapMonth: false,
      }),
    ).toBe('农历 2024年 正月 初一（公历 2024-02-10）')
  })

  it('omits the solar annotation when a lunar day cannot be converted', () => {
    expect(
      formatBirthDateDisplay({
        birthDate: '2020-05-01',
        birthCalendar: 'lunar',
        birthLeapMonth: true,
      }),
    ).toBe('农历 2020年 闰五月 初一')
    expect(
      formatBirthDateDisplay({
        birthDate: '2020-04-30',
        birthCalendar: 'lunar',
        birthLeapMonth: true,
      }),
    ).toBe('农历 2020年 闰四月 三十')
  })
})
