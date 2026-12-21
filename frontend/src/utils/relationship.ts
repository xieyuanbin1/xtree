import type { Gender, ParentRole } from '../types'
import { comparePartialDates } from './dates'
import { isCompleteValid } from './partialDate'

export function roleForGender(gender: Gender | undefined): ParentRole | '' {
  if (gender === 'male') return 'father'
  if (gender === 'female') return 'mother'
  return ''
}

export function validateSpouseDates(
  marriageDate: string,
  divorceDate: string,
  divorced: boolean,
): string | null {
  if (!isCompleteValid(marriageDate)) return '结婚日期格式不正确'
  if (divorced && !isCompleteValid(divorceDate)) return '离婚日期格式不正确'
  if (
    divorced &&
    marriageDate &&
    divorceDate &&
    comparePartialDates(divorceDate, marriageDate) < 0
  ) {
    return '离婚日期不能早于结婚日期'
  }
  return null
}

export function parseOrderInput(
  raw: string,
  label: string,
): { value: number | null; error: string | null } {
  const trimmed = raw.trim()
  if (!trimmed) return { value: null, error: null }
  if (!/^\d+$/.test(trimmed)) {
    return { value: null, error: `${label}应为 1-999 的整数` }
  }
  const value = Number(trimmed)
  if (value < 1 || value > 999) {
    return { value: null, error: `${label}应为 1-999 的整数` }
  }
  return { value, error: null }
}
