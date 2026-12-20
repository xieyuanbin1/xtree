import { describe, expect, it } from 'vitest'
import {
  getBirthDateError,
  getLunarBirthDateError,
  lunarFieldsFromValue,
  switchBirthCalendar,
} from './birthDate'
import { lunarToSolar } from './lunar'

function dateFromSolarString(solar: string): Date {
  const [year, month, day] = solar.split('-').map(Number)
  return new Date(year, month - 1, day)
}

describe('lunarFieldsFromValue', () => {
  it('maps empty, year, month and day lunar dates into editable fields', () => {
    expect(lunarFieldsFromValue('')).toEqual({
      precision: 'none',
      year: '',
      month: '',
      day: '',
    })
    expect(lunarFieldsFromValue('2020')).toEqual({
      precision: 'year',
      year: '2020',
      month: '',
      day: '',
    })
    expect(lunarFieldsFromValue('2020-04')).toEqual({
      precision: 'month',
      year: '2020',
      month: '4',
      day: '',
    })
    expect(lunarFieldsFromValue('2020-04-01')).toEqual({
      precision: 'day',
      year: '2020',
      month: '4',
      day: '1',
    })
    expect(lunarFieldsFromValue('2024-01-30')).toEqual({
      precision: 'day',
      year: '2024',
      month: '1',
      day: '30',
    })
  })

  it('keeps malformed values visible with safe select values', () => {
    expect(lunarFieldsFromValue('19')).toEqual({
      precision: 'year',
      year: '19',
      month: '',
      day: '',
    })
    expect(lunarFieldsFromValue('2020-13')).toEqual({
      precision: 'month',
      year: '2020',
      month: '',
      day: '',
    })
    expect(lunarFieldsFromValue('2020-4-1')).toEqual({
      precision: 'day',
      year: '2020',
      month: '4',
      day: '1',
    })
  })
})

describe('getLunarBirthDateError', () => {
  const now = dateFromSolarString(lunarToSolar('2026-11-12', false)!)

  it('accepts empty, year, month and day dates that are valid', () => {
    expect(getLunarBirthDateError('', false, now)).toBeNull()
    expect(getLunarBirthDateError('', true, now)).toBe('未填写农历日期时不能设置闰月')
    expect(getLunarBirthDateError('2020', false, now)).toBeNull()
    expect(getLunarBirthDateError('2020-04', false, now)).toBeNull()
    expect(getLunarBirthDateError('2020-04', true, now)).toBeNull()
    expect(getLunarBirthDateError('2020-04-01', true, now)).toBeNull()
    expect(getLunarBirthDateError('2024-01-29', false, now)).toBeNull()
  })

  it('reports invalid leap months and year-only leap flags', () => {
    expect(getLunarBirthDateError('2020-05-01', true, now)).toBe('该年没有闰五月')
    expect(getLunarBirthDateError('2024-04', true, now)).toBe('该年没有闰四月')
    expect(getLunarBirthDateError('2020', true, now)).toBe('仅月或日精度可设置闰月')
  })

  it('reports small months without day 30', () => {
    expect(getLunarBirthDateError('2020-04-30', true, now)).toBe('该月没有三十')
    expect(getLunarBirthDateError('2024-01-30', false, now)).toBe('该月没有三十')
  })

  it('reports future dates against the lunar date of today', () => {
    expect(getLunarBirthDateError('2026-11-12', false, now)).toBeNull()
    expect(getLunarBirthDateError('2026-11-13', false, now)).toBe('出生日期不能晚于今天')
    expect(getLunarBirthDateError('2026-12', false, now)).toBe('出生日期不能晚于今天')
    expect(getLunarBirthDateError('2027', false, now)).toBe('出生日期不能晚于今天')
  })

  it('reports malformed and out-of-range lunar dates', () => {
    expect(getLunarBirthDateError('19', false, now)).toBe('请补全或检查农历日期')
    expect(getLunarBirthDateError('2020-4-1', false, now)).toBe('请补全或检查农历日期')
    expect(getLunarBirthDateError('2020-13', false, now)).toBe('请补全或检查农历日期')
    expect(getLunarBirthDateError('0000', false, now)).toBe('农历日期超出支持范围')
  })
})

describe('getBirthDateError', () => {
  it('accepts empty birth dates and validates solar dates', () => {
    expect(getBirthDateError('', 'solar', false)).toBeNull()
    expect(getBirthDateError('', 'lunar', false)).toBeNull()
    expect(getBirthDateError('', 'lunar', true)).toBe('未填写农历日期时不能设置闰月')
    expect(getBirthDateError('', 'solar', true)).toBe('公历出生日期不能设置闰月')
    expect(getBirthDateError('2024-02', 'solar', false)).toBeNull()
    expect(getBirthDateError('2024-02-29', 'solar', false)).toBeNull()
    expect(getBirthDateError('not-a-date', 'solar', false)).toBe(
      '日期格式不完整或无效，请补全或重新选择',
    )
  })

  it('delegates lunar validation to the lunar-specific messages', () => {
    const now = dateFromSolarString(lunarToSolar('2026-11-12', false)!)
    expect(getBirthDateError('2020-05-01', 'lunar', true, now)).toBe('该年没有闰五月')
    expect(getBirthDateError('2020-04-01', 'lunar', true, now)).toBeNull()
  })
})

describe('switchBirthCalendar', () => {
  it('auto-converts valid day-precision dates in both directions', () => {
    expect(
      switchBirthCalendar(
        { birthDate: '2020-05-23', birthCalendar: 'solar', birthLeapMonth: false },
        'lunar',
      ),
    ).toEqual({
      birthDate: '2020-04-01',
      birthCalendar: 'lunar',
      birthLeapMonth: true,
      warning: false,
    })
    expect(
      switchBirthCalendar(
        { birthDate: '2020-04-01', birthCalendar: 'lunar', birthLeapMonth: true },
        'solar',
      ),
    ).toEqual({
      birthDate: '2020-05-23',
      birthCalendar: 'solar',
      birthLeapMonth: false,
      warning: false,
    })
    expect(
      switchBirthCalendar(
        { birthDate: '2024-02-10', birthCalendar: 'solar', birthLeapMonth: false },
        'lunar',
      ),
    ).toEqual({
      birthDate: '2024-01-01',
      birthCalendar: 'lunar',
      birthLeapMonth: false,
      warning: false,
    })
    expect(
      switchBirthCalendar(
        { birthDate: '2024-01-01', birthCalendar: 'lunar', birthLeapMonth: false },
        'solar',
      ),
    ).toEqual({
      birthDate: '2024-02-10',
      birthCalendar: 'solar',
      birthLeapMonth: false,
      warning: false,
    })
  })

  it('keeps values and warns when conversion is impossible', () => {
    expect(
      switchBirthCalendar(
        { birthDate: '1990', birthCalendar: 'solar', birthLeapMonth: false },
        'lunar',
      ),
    ).toEqual({
      birthDate: '1990',
      birthCalendar: 'lunar',
      birthLeapMonth: false,
      warning: true,
    })
    expect(
      switchBirthCalendar(
        { birthDate: '1990-05', birthCalendar: 'solar', birthLeapMonth: false },
        'lunar',
      ),
    ).toEqual({
      birthDate: '1990-05',
      birthCalendar: 'lunar',
      birthLeapMonth: false,
      warning: true,
    })
    expect(
      switchBirthCalendar(
        { birthDate: '', birthCalendar: 'solar', birthLeapMonth: false },
        'lunar',
      ),
    ).toEqual({
      birthDate: '',
      birthCalendar: 'lunar',
      birthLeapMonth: false,
      warning: false,
    })
    expect(
      switchBirthCalendar(
        { birthDate: 'not-a-date', birthCalendar: 'solar', birthLeapMonth: false },
        'lunar',
      ),
    ).toEqual({
      birthDate: 'not-a-date',
      birthCalendar: 'lunar',
      birthLeapMonth: false,
      warning: true,
    })
  })

  it('clears the leap flag and warns when switching invalid or partial lunar values to solar', () => {
    expect(
      switchBirthCalendar(
        { birthDate: '2020-04', birthCalendar: 'lunar', birthLeapMonth: true },
        'solar',
      ),
    ).toEqual({
      birthDate: '2020-04',
      birthCalendar: 'solar',
      birthLeapMonth: false,
      warning: true,
    })
    expect(
      switchBirthCalendar(
        { birthDate: '2020', birthCalendar: 'lunar', birthLeapMonth: true },
        'solar',
      ),
    ).toEqual({
      birthDate: '2020',
      birthCalendar: 'solar',
      birthLeapMonth: false,
      warning: true,
    })
    expect(
      switchBirthCalendar(
        { birthDate: '2020-05-01', birthCalendar: 'lunar', birthLeapMonth: true },
        'solar',
      ),
    ).toEqual({
      birthDate: '2020-05-01',
      birthCalendar: 'solar',
      birthLeapMonth: false,
      warning: true,
    })
    expect(
      switchBirthCalendar(
        { birthDate: '', birthCalendar: 'lunar', birthLeapMonth: false },
        'solar',
      ),
    ).toEqual({
      birthDate: '',
      birthCalendar: 'solar',
      birthLeapMonth: false,
      warning: false,
    })
  })

  it('is a no-op when switching to the current calendar', () => {
    const value = {
      birthDate: '2020-04-01',
      birthCalendar: 'lunar' as const,
      birthLeapMonth: true,
    }
    expect(switchBirthCalendar(value, 'lunar')).toEqual({ ...value, warning: false })
  })
})
