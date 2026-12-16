import { isValidPartialDate, parsePartialDate } from './dates'

export type DatePrecision = 'none' | 'year' | 'month' | 'day'

export interface PartialDateFields {
  precision: DatePrecision
  year: string
  month: string
  day: string
}

export function isCompleteValid(value: string): boolean {
  return value === '' || isValidPartialDate(value)
}

export function precisionOf(value: string): DatePrecision {
  if (!value) return 'none'
  return parsePartialDate(value)?.precision ?? 'none'
}

export function pad2(value: string): string {
  return value.padStart(2, '0')
}

export function assemble(
  precision: DatePrecision,
  year: string,
  month: string,
  day: string,
): string {
  if (precision === 'none') return ''
  if (!year) return ''
  if (precision === 'year') return year
  if (!month) return year
  const ym = `${year}-${pad2(month)}`
  if (precision === 'month') return ym
  if (!day) return ym
  return `${ym}-${pad2(day)}`
}

/**
 * Convert an external string into editable fields.
 *
 * Valid partial dates are split according to their real precision. Malformed
 * non-empty strings are still shown (instead of silently falling back to
 * "未填写") so callers can surface an invalid state and avoid hidden values.
 */
export function fieldsFromValue(value: string): PartialDateFields {
  if (!value) {
    return { precision: 'none', year: '', month: '', day: '' }
  }
  const parsed = parsePartialDate(value)
  if (parsed) {
    return {
      precision: parsed.precision,
      year: String(parsed.year).padStart(4, '0'),
      month: parsed.month ? pad2(String(parsed.month)) : '',
      day: parsed.day ? pad2(String(parsed.day)) : '',
    }
  }

  const parts = value.split('-')
  const year = (parts[0] ?? '').replace(/\D/g, '').slice(0, 4)
  const month = (parts[1] ?? '').replace(/\D/g, '').slice(0, 2)
  const day = (parts[2] ?? '').replace(/\D/g, '').slice(0, 2)
  if (parts.length >= 3 || day) {
    return { precision: 'day', year, month, day }
  }
  if (parts.length === 2 || month) {
    return { precision: 'month', year, month, day: '' }
  }
  return { precision: 'year', year, month: '', day: '' }
}
