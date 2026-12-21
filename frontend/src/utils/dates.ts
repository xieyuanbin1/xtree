import type { BirthCalendar } from '../types'
import { calcLunarAgeText, lunarToSolar } from './lunar'

interface Parts {
  year: number
  month: number
  day: number
  precision: 'year' | 'month' | 'day'
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

export function parsePartialDate(s: string): Parts | null {
  if (!s) return null
  let m = /^(\d{4})$/.exec(s)
  if (m) {
    const year = Number(m[1])
    return year >= 1 ? { year, month: 0, day: 0, precision: 'year' } : null
  }
  m = /^(\d{4})-(\d{2})$/.exec(s)
  if (m) {
    const year = Number(m[1])
    const month = Number(m[2])
    if (year < 1 || month < 1 || month > 12) return null
    return { year, month, day: 0, precision: 'month' }
  }
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (m) {
    const year = Number(m[1])
    const month = Number(m[2])
    const day = Number(m[3])
    if (year < 1 || month < 1 || month > 12) return null
    if (day < 1 || day > daysInMonth(year, month)) return null
    return { year, month, day, precision: 'day' }
  }
  return null
}

export function isValidPartialDate(s: string): boolean {
  return parsePartialDate(s) !== null
}

export function comparePartialDates(a: string, b: string): number {
  const pa = parsePartialDate(a)
  const pb = parsePartialDate(b)
  if (!pa || !pb) return 0
  if (pa.year !== pb.year) return pa.year < pb.year ? -1 : 1
  if (pa.month && pb.month && pa.month !== pb.month) return pa.month < pb.month ? -1 : 1
  if (pa.day && pb.day && pa.day !== pb.day) return pa.day < pb.day ? -1 : 1
  return 0
}

function isLeapYear(y: number): boolean {
  return y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)
}

function ageBetween(birth: Parts, refYear: number, refMonth: number, refDay: number): number {
  let age = refYear - birth.year
  let bMonth = birth.month
  let bDay = birth.day
  // 非闰年 2 月 29 日生日按 2 月 28 日计（Q5）
  if (bMonth === 2 && bDay === 29 && !isLeapYear(refYear)) {
    bDay = 28
  }
  const beforeBirthday =
    refMonth < bMonth || (refMonth === bMonth && refDay < bDay)
  if (beforeBirthday) age -= 1
  return age
}

export function calcAgeText(
  birthDate: string | null,
  deathDate: string | null,
  isDeceased: boolean,
  now: Date = new Date(),
  birthCalendar: BirthCalendar = 'solar',
  birthLeapMonth = false,
  deathCalendar: BirthCalendar = 'solar',
  deathLeapMonth = false,
): string {
  let deathSolar = deathDate
  if (deathDate && deathCalendar === 'lunar') {
    deathSolar = lunarToSolar(deathDate, deathLeapMonth)
  }
  if (birthCalendar === 'lunar') {
    return calcLunarAgeText(birthDate, birthLeapMonth, deathSolar, isDeceased, now)
  }
  const birth = birthDate ? parsePartialDate(birthDate) : null
  if (!birth || birth.precision !== 'day') return '—'
  if (isDeceased) {
    const death = deathSolar ? parsePartialDate(deathSolar) : null
    if (!death || death.precision !== 'day') return '—'
    return `享年 ${ageBetween(birth, death.year, death.month, death.day)} 岁`
  }
  return `${ageBetween(birth, now.getFullYear(), now.getMonth() + 1, now.getDate())}岁`
}
