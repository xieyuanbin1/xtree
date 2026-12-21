import type { BirthCalendar } from '../types'
import {
  LUNAR_MONTH_NAMES,
  MAX_LUNAR_YEAR,
  MIN_LUNAR_YEAR,
  formatLunarDay,
  getLunarLeapMonth,
  getLunarMonthDayCount,
  isValidBirthDate,
  isValidLunarPartialDate,
  lunarToSolar,
  parseLunarDate,
  solarToLunar,
} from './lunar'
import type { DatePrecision, PartialDateFields } from './partialDate'

export interface BirthDateValue {
  birthDate: string
  birthCalendar: BirthCalendar
  birthLeapMonth: boolean
}

export interface BirthCalendarSwitchResult extends BirthDateValue {
  warning: boolean
}

export const BIRTH_CALENDAR_SWITCH_WARNING = '当前精度无法自动换算，请确认日期'

/**
 * Convert an arbitrary date value into editable lunar select/number fields.
 * Values that cannot be parsed keep their raw components visible where possible.
 */
export function lunarFieldsFromValue(value: string): PartialDateFields {
  if (!value) {
    return { precision: 'none', year: '', month: '', day: '' }
  }
  const parsed = parseLunarDate(value, false)
  if (parsed) {
    return {
      precision: parsed.precision,
      year: String(parsed.year).padStart(4, '0'),
      month: parsed.month ? String(parsed.month) : '',
      day: parsed.day ? String(parsed.day) : '',
    }
  }

  const parts = value.split('-')
  const year = (parts[0] ?? '').replace(/\D/g, '').slice(0, 4)
  const rawMonth = (parts[1] ?? '').replace(/\D/g, '').slice(0, 2)
  const rawDay = (parts[2] ?? '').replace(/\D/g, '').slice(0, 2)
  const monthNumber = rawMonth ? Number(rawMonth) : 0
  const dayNumber = rawDay ? Number(rawDay) : 0
  const month = monthNumber >= 1 && monthNumber <= 12 ? String(monthNumber) : ''
  const day = dayNumber >= 1 && dayNumber <= 30 ? String(dayNumber) : ''
  let precision: DatePrecision = 'year'
  if (parts.length >= 3 || rawDay) precision = 'day'
  else if (parts.length === 2 || rawMonth) precision = 'month'
  return { precision, year, month, day }
}

/**
 * User-facing validation message for a lunar partial date, or null when valid.
 * Empty values are valid unless the leap-month flag is set.
 */
export function getLunarBirthDateError(
  date: string,
  leap = false,
  now: Date = new Date(),
  fieldLabel = '出生日期',
): string | null {
  const futureMessage = `${fieldLabel}不能晚于今天`
  const emptyLeapMessage =
    fieldLabel === '出生日期'
      ? '未填写农历日期时不能设置闰月'
      : `未填写${fieldLabel}时不能设置闰月`
  if (!date.trim()) return leap ? emptyLeapMessage : null

  const yearMatch = /^(\d{4})(?:-|$)/.exec(date)
  if (yearMatch) {
    const year = Number(yearMatch[1])
    if (year < MIN_LUNAR_YEAR || year > MAX_LUNAR_YEAR) return '农历日期超出支持范围'
  }
  if (leap && /^\d{4}$/.test(date)) return '仅月或日精度可设置闰月'

  const parts = parseLunarDate(date, leap)
  if (!parts) return '请补全或检查农历日期'

  if (parts.precision === 'year') {
    return isValidLunarPartialDate(date, false, now) ? null : futureMessage
  }

  const leapMonth = getLunarLeapMonth(parts.year)
  if (leapMonth === null) return '农历日期超出支持范围'
  if (leap && leapMonth !== parts.month) {
    return `该年没有闰${LUNAR_MONTH_NAMES[parts.month - 1]}`
  }

  if (parts.precision === 'day') {
    const dayCount = getLunarMonthDayCount(parts.year, parts.month, parts.leap)
    if (dayCount === null) return '请补全或检查农历日期'
    if (parts.day > dayCount) return `该月没有${formatLunarDay(parts.day)}`
  }

  if (!isValidLunarPartialDate(date, leap, now)) return futureMessage
  return null
}

/** User-facing validation message for a date in either calendar, or null when valid. */
export function getBirthDateError(
  date: string,
  calendar: BirthCalendar,
  leap = false,
  now: Date = new Date(),
  fieldLabel = '出生日期',
): string | null {
  const solarLeapMessage =
    fieldLabel === '出生日期'
      ? '公历出生日期不能设置闰月'
      : `公历${fieldLabel}不能设置闰月`
  const emptyLunarLeapMessage =
    fieldLabel === '出生日期'
      ? '未填写农历日期时不能设置闰月'
      : `未填写${fieldLabel}时不能设置闰月`
  if (!date.trim()) {
    if (!leap) return null
    return calendar === 'lunar' ? emptyLunarLeapMessage : solarLeapMessage
  }
  if (calendar === 'lunar') return getLunarBirthDateError(date, leap, now, fieldLabel)
  if (leap) return solarLeapMessage
  return isValidBirthDate(date, 'solar', false, now)
    ? null
    : '日期格式不完整或无效，请补全或重新选择'
}

/**
 * Switch the birth calendar, auto-converting only complete valid day-precision
 * dates. Lower precision or unconvertible values keep their raw date string.
 * Switching to solar always clears the leap-month flag.
 */
export function switchBirthCalendar(
  current: BirthDateValue,
  target: BirthCalendar,
): BirthCalendarSwitchResult {
  if (current.birthCalendar === target) {
    return { ...current, warning: false }
  }

  if (current.birthDate === '') {
    return {
      birthDate: '',
      birthCalendar: target,
      birthLeapMonth: false,
      warning: false,
    }
  }

  if (target === 'lunar') {
    if (
      current.birthDate &&
      isValidBirthDate(current.birthDate, 'solar', current.birthLeapMonth)
    ) {
      const converted = solarToLunar(current.birthDate)
      if (converted) {
        return {
          birthDate: converted.date,
          birthCalendar: 'lunar',
          birthLeapMonth: converted.leap,
          warning: false,
        }
      }
    }
    return {
      birthDate: current.birthDate,
      birthCalendar: 'lunar',
      birthLeapMonth: false,
      warning: true,
    }
  }

  if (
    current.birthDate &&
    isValidBirthDate(current.birthDate, 'lunar', current.birthLeapMonth)
  ) {
    const converted = lunarToSolar(current.birthDate, current.birthLeapMonth)
    if (converted) {
      return {
        birthDate: converted,
        birthCalendar: 'solar',
        birthLeapMonth: false,
        warning: false,
      }
    }
  }
  return {
    birthDate: current.birthDate,
    birthCalendar: 'solar',
    birthLeapMonth: false,
    warning: true,
  }
}
