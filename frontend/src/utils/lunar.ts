import { Lunar, LunarYear, Solar } from 'lunar-javascript'
import type { BirthCalendar } from '../types'

export const MIN_LUNAR_YEAR = 1
export const MAX_LUNAR_YEAR = 9999

export const LUNAR_MONTH_NAMES = [
  '正月',
  '二月',
  '三月',
  '四月',
  '五月',
  '六月',
  '七月',
  '八月',
  '九月',
  '十月',
  '冬月',
  '腊月',
] as const

export const LUNAR_DAY_NAMES = [
  '初一',
  '初二',
  '初三',
  '初四',
  '初五',
  '初六',
  '初七',
  '初八',
  '初九',
  '初十',
  '十一',
  '十二',
  '十三',
  '十四',
  '十五',
  '十六',
  '十七',
  '十八',
  '十九',
  '二十',
  '廿一',
  '廿二',
  '廿三',
  '廿四',
  '廿五',
  '廿六',
  '廿七',
  '廿八',
  '廿九',
  '三十',
] as const

export type LunarPrecision = 'year' | 'month' | 'day'

export interface LunarDateParts {
  year: number
  month: number
  day: number
  precision: LunarPrecision
  leap: boolean
}

export interface LunarDisplayInput {
  birthDate: string | null | undefined
  birthCalendar?: BirthCalendar
  birthLeapMonth?: boolean
}

interface SolarParts {
  year: number
  month: number
  day: number
  precision: LunarPrecision
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function pad4(value: number): string {
  return String(value).padStart(4, '0')
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

function parseSolarPartialDate(date: string): SolarParts | null {
  if (!date) return null
  let match = /^(\d{4})$/.exec(date)
  if (match) {
    const year = Number(match[1])
    return year >= 1 ? { year, month: 0, day: 0, precision: 'year' } : null
  }
  match = /^(\d{4})-(\d{2})$/.exec(date)
  if (match) {
    const year = Number(match[1])
    const month = Number(match[2])
    if (year < 1 || month < 1 || month > 12) return null
    return { year, month, day: 0, precision: 'month' }
  }
  match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (match) {
    const year = Number(match[1])
    const month = Number(match[2])
    const day = Number(match[3])
    if (year < 1 || month < 1 || month > 12) return null
    if (day < 1 || day > daysInMonth(year, month)) return null
    return { year, month, day, precision: 'day' }
  }
  return null
}

function solarStringFromDate(date: Date): string | null {
  const year = date.getFullYear()
  const month = date.getMonth() + 1
  const day = date.getDate()
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null
  }
  if (year < 1 || year > 9999) return null
  return `${pad4(year)}-${pad2(month)}-${pad2(day)}`
}

/**
 * Parse the syntactic form of a lunar partial date (YYYY / YYYY-MM / YYYY-MM-DD).
 * Calendar validity (leap month existence, actual day count, range) is checked
 * separately by the validators; this never throws.
 */
export function parseLunarDate(date: string, leap = false): LunarDateParts | null {
  if (!date) return null
  let match = /^(\d{4})$/.exec(date)
  if (match) {
    const year = Number(match[1])
    if (year < MIN_LUNAR_YEAR || year > MAX_LUNAR_YEAR || leap) return null
    return { year, month: 0, day: 0, precision: 'year', leap: false }
  }
  match = /^(\d{4})-(\d{2})$/.exec(date)
  if (match) {
    const year = Number(match[1])
    const month = Number(match[2])
    if (year < MIN_LUNAR_YEAR || year > MAX_LUNAR_YEAR) return null
    if (month < 1 || month > 12) return null
    return { year, month, day: 0, precision: 'month', leap }
  }
  match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (match) {
    const year = Number(match[1])
    const month = Number(match[2])
    const day = Number(match[3])
    if (year < MIN_LUNAR_YEAR || year > MAX_LUNAR_YEAR) return null
    if (month < 1 || month > 12) return null
    if (day < 1 || day > 30) return null
    return { year, month, day, precision: 'day', leap }
  }
  return null
}

export function formatLunarMonth(month: number, leap = false): string {
  if (!Number.isInteger(month) || month < 1 || month > 12) return ''
  return `${leap ? '闰' : ''}${LUNAR_MONTH_NAMES[month - 1]}`
}

export function formatLunarDay(day: number): string {
  if (!Number.isInteger(day) || day < 1 || day > 30) return ''
  return LUNAR_DAY_NAMES[day - 1]
}

/** Leap month number (1-12) for a lunar year, 0 if none, null when unsupported. */
export function getLunarLeapMonth(year: number): number | null {
  if (!Number.isInteger(year) || year < MIN_LUNAR_YEAR || year > MAX_LUNAR_YEAR) return null
  try {
    const leap = LunarYear.fromYear(year).getLeapMonth()
    return Number.isInteger(leap) ? leap : null
  } catch {
    return null
  }
}

/** Actual day count (29/30) of a lunar month, including leap months; null if unsupported/invalid. */
export function getLunarMonthDayCount(
  year: number,
  month: number,
  leap = false,
): number | null {
  if (!Number.isInteger(year) || year < MIN_LUNAR_YEAR || year > MAX_LUNAR_YEAR) return null
  if (!Number.isInteger(month) || month < 1 || month > 12) return null
  try {
    const lunarYear = LunarYear.fromYear(year)
    if (leap && lunarYear.getLeapMonth() !== month) return null
    const lunarMonth = lunarYear.getMonth(leap ? -month : month)
    if (!lunarMonth) return null
    const count = lunarMonth.getDayCount()
    return count === 29 || count === 30 ? count : null
  } catch {
    return null
  }
}

function validateLunarParts(parts: LunarDateParts): boolean {
  if (!Number.isInteger(parts.year)) return false
  if (parts.year < MIN_LUNAR_YEAR || parts.year > MAX_LUNAR_YEAR) return false
  if (parts.precision === 'year') return !parts.leap
  if (!Number.isInteger(parts.month) || parts.month < 1 || parts.month > 12) return false
  const leapMonth = getLunarLeapMonth(parts.year)
  if (leapMonth === null) return false
  if (parts.leap && leapMonth !== parts.month) return false
  if (parts.precision === 'day') {
    if (!Number.isInteger(parts.day) || parts.day < 1 || parts.day > 30) return false
    const dayCount = getLunarMonthDayCount(parts.year, parts.month, parts.leap)
    if (dayCount === null || parts.day > dayCount) return false
  }
  return true
}

function monthOrdinal(month: number, leap: boolean): number {
  return (month - 1) * 2 + (leap ? 1 : 0)
}

function compareLunarParts(a: LunarDateParts, b: LunarDateParts): number {
  if (a.year !== b.year) return a.year < b.year ? -1 : 1
  if (!a.month || !b.month) return 0
  const aOrdinal = monthOrdinal(a.month, a.leap)
  const bOrdinal = monthOrdinal(b.month, b.leap)
  if (aOrdinal !== bOrdinal) return aOrdinal < bOrdinal ? -1 : 1
  if (!a.day || !b.day) return 0
  if (a.day !== b.day) return a.day < b.day ? -1 : 1
  return 0
}

function compareLunarMonthDay(
  aMonth: number,
  aLeap: boolean,
  aDay: number,
  bMonth: number,
  bLeap: boolean,
  bDay: number,
): number {
  const aOrdinal = monthOrdinal(aMonth, aLeap)
  const bOrdinal = monthOrdinal(bMonth, bLeap)
  if (aOrdinal !== bOrdinal) return aOrdinal < bOrdinal ? -1 : 1
  if (aDay !== bDay) return aDay < bDay ? -1 : 1
  return 0
}

export function lunarToSolar(date: string, leap = false): string | null {
  const parts = parseLunarDate(date, leap)
  if (!parts || parts.precision !== 'day') return null
  if (!validateLunarParts(parts)) return null
  try {
    const signedMonth = parts.leap ? -parts.month : parts.month
    const solar = Lunar.fromYmd(parts.year, signedMonth, parts.day).getSolar()
    const year = solar.getYear()
    const month = solar.getMonth()
    const day = solar.getDay()
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null
    if (year < 1 || year > 9999) return null
    const result = `${pad4(year)}-${pad2(month)}-${pad2(day)}`
    const parsed = parseSolarPartialDate(result)
    return parsed && parsed.precision === 'day' ? result : null
  } catch {
    return null
  }
}

export function solarToLunar(date: string): { date: string; leap: boolean } | null {
  const parsed = parseSolarPartialDate(date)
  if (!parsed || parsed.precision !== 'day') return null
  try {
    const lunar = Solar.fromYmd(parsed.year, parsed.month, parsed.day).getLunar()
    const year = lunar.getYear()
    if (!Number.isInteger(year) || year < MIN_LUNAR_YEAR || year > MAX_LUNAR_YEAR) return null
    const rawMonth = lunar.getMonth()
    const leap = rawMonth < 0
    const month = Math.abs(rawMonth)
    const day = lunar.getDay()
    if (!Number.isInteger(month) || month < 1 || month > 12) return null
    if (!Number.isInteger(day) || day < 1 || day > 30) return null
    return { date: `${pad4(year)}-${pad2(month)}-${pad2(day)}`, leap }
  } catch {
    return null
  }
}

export function isValidLunarPartialDate(
  date: string,
  leap = false,
  now: Date = new Date(),
): boolean {
  const parts = parseLunarDate(date, leap)
  if (!parts || !validateLunarParts(parts)) return false
  const nowSolar = solarStringFromDate(now)
  if (!nowSolar) return false
  const today = solarToLunar(nowSolar)
  if (!today) return false
  const todayParts = parseLunarDate(today.date, today.leap)
  if (!todayParts) return false
  return compareLunarParts(parts, todayParts) <= 0
}

export function isValidBirthDate(
  date: string,
  calendar: BirthCalendar,
  leap = false,
  now: Date = new Date(),
): boolean {
  if (!date) return !leap
  if (calendar === 'lunar') return isValidLunarPartialDate(date, leap, now)
  if (leap) return false
  return parseSolarPartialDate(date) !== null
}

export function formatCalendarDateDisplay(
  date: string | null | undefined,
  calendar: BirthCalendar = 'solar',
  leapMonth = false,
): string {
  if (!date || !date.trim()) return '—'
  if (calendar !== 'lunar') return date
  const parts = parseLunarDate(date, leapMonth)
  if (!parts) return date
  let text = `农历 ${pad4(parts.year)}年`
  if (parts.month) {
    text += ` ${formatLunarMonth(parts.month, parts.leap)}`
  }
  if (parts.day) {
    text += ` ${formatLunarDay(parts.day)}`
    const solar = lunarToSolar(date, parts.leap)
    if (solar) text += `（公历 ${solar}）`
  }
  return text
}

export function formatBirthDateDisplay(input: LunarDisplayInput): string {
  const { birthDate, birthCalendar = 'solar', birthLeapMonth = false } = input
  return formatCalendarDateDisplay(birthDate, birthCalendar, birthLeapMonth)
}

export function formatDeathDateDisplay(
  deathDate: string | null | undefined,
  deathCalendar: BirthCalendar = 'solar',
  deathLeapMonth = false,
): string {
  return formatCalendarDateDisplay(deathDate, deathCalendar, deathLeapMonth)
}

function effectiveBirthdayInYear(
  birth: LunarDateParts,
  refYear: number,
): { leap: boolean; day: number } | null {
  const refLeapMonth = getLunarLeapMonth(refYear)
  if (refLeapMonth === null) return null
  const leap = birth.leap && refLeapMonth === birth.month
  const dayCount = getLunarMonthDayCount(refYear, birth.month, leap)
  if (dayCount === null) return null
  return { leap, day: Math.min(birth.day, dayCount) }
}

function lunarAgeBetween(birth: LunarDateParts, ref: LunarDateParts): number | null {
  if (ref.year < birth.year) return null
  const effective = effectiveBirthdayInYear(birth, ref.year)
  if (!effective) return null
  let age = ref.year - birth.year
  const beforeBirthday =
    compareLunarMonthDay(
      ref.month,
      ref.leap,
      ref.day,
      birth.month,
      effective.leap,
      effective.day,
    ) < 0
  if (beforeBirthday) age -= 1
  return age
}

export function calcLunarAgeText(
  birthDate: string | null,
  birthLeapMonth: boolean,
  deathDate: string | null,
  isDeceased: boolean,
  now: Date = new Date(),
): string {
  if (!birthDate) return '—'
  const birth = parseLunarDate(birthDate, birthLeapMonth)
  if (!birth || birth.precision !== 'day' || !validateLunarParts(birth)) return '—'

  let refSolar: string | null
  if (isDeceased) {
    if (!deathDate) return '—'
    refSolar = deathDate
  } else {
    refSolar = solarStringFromDate(now)
    if (!refSolar) return '—'
  }
  const refLunar = solarToLunar(refSolar)
  if (!refLunar) return '—'
  const ref = parseLunarDate(refLunar.date, refLunar.leap)
  if (!ref) return '—'
  const age = lunarAgeBetween(birth, ref)
  if (age === null || age < 0) return '—'
  return isDeceased ? `享年 ${age} 岁` : `${age}岁`
}
