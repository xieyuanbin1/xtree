import { useEffect, useRef, useState } from 'react'
import { isValidPartialDate, parsePartialDate } from '../utils/dates'

export type DatePrecision = 'none' | 'year' | 'month' | 'day'

export function isCompleteValid(value: string): boolean {
  return value === '' || isValidPartialDate(value)
}

function precisionOf(value: string): DatePrecision {
  if (!value) return 'none'
  if (value.length === 4) return 'year'
  if (value.length === 7) return 'month'
  if (value.length === 10) return 'day'
  return 'none'
}

function pad2(value: string): string {
  return value.padStart(2, '0')
}

function assemble(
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

interface Props {
  value: string
  onChange: (value: string) => void
  label?: string
}

export default function PartialDateInput({ value, onChange, label }: Props) {
  const [precision, setPrecision] = useState<DatePrecision>(() => precisionOf(value))
  const [year, setYear] = useState('')
  const [month, setMonth] = useState('')
  const [day, setDay] = useState('')
  const lastEmittedRef = useRef<string | null>(null)

  // Sync local fields when the external value changes (e.g. switching edit target).
  useEffect(() => {
    if (value === lastEmittedRef.current) {
      lastEmittedRef.current = null
      return
    }
    lastEmittedRef.current = null
    const parsed = parsePartialDate(value)
    if (!parsed) {
      setPrecision(precisionOf(value))
      setYear(value.replace(/\D/g, '').slice(0, 4))
      setMonth('')
      setDay('')
      return
    }
    setPrecision(parsed.precision)
    setYear(String(parsed.year).padStart(4, '0'))
    setMonth(parsed.month ? pad2(String(parsed.month)) : '')
    setDay(parsed.day ? pad2(String(parsed.day)) : '')
  }, [value])

  const emit = (next: string) => {
    lastEmittedRef.current = next === value ? null : next
    onChange(next)
  }

  const handlePrecision = (next: DatePrecision) => {
    setPrecision(next)
    if (next === 'none') {
      setYear('')
      setMonth('')
      setDay('')
      emit('')
      return
    }
    emit(assemble(next, year, month, day))
  }

  const handleYear = (raw: string) => {
    const next = raw.replace(/\D/g, '').slice(0, 4)
    setYear(next)
    emit(assemble(precision, next, month, day))
  }

  const handleMonth = (raw: string) => {
    const next = raw.replace(/\D/g, '').slice(0, 2)
    setMonth(next)
    emit(assemble(precision, year, next, day))
  }

  const handleDay = (raw: string) => {
    const next = raw.replace(/\D/g, '').slice(0, 2)
    setDay(next)
    emit(assemble(precision, year, month, next))
  }

  const groupLabel = label ?? '日期'
  const showYear = precision !== 'none'
  const showMonth = precision === 'month' || precision === 'day'
  const showDay = precision === 'day'

  return (
    <div className="form-field partial-date-field">
      {label && <span className="form-label">{label}</span>}
      <div className="partial-date" role="group" aria-label={groupLabel}>
        <select
          aria-label={`${groupLabel}精度`}
          value={precision}
          onChange={(e) => handlePrecision(e.target.value as DatePrecision)}
        >
          <option value="none">未填写</option>
          <option value="year">年</option>
          <option value="month">年-月</option>
          <option value="day">年-月-日</option>
        </select>
        {showYear && (
          <input
            className="date-part year"
            aria-label={`${groupLabel}年份`}
            placeholder="年"
            inputMode="numeric"
            maxLength={4}
            value={year}
            onChange={(e) => handleYear(e.target.value)}
          />
        )}
        {showMonth && (
          <input
            className="date-part month"
            aria-label={`${groupLabel}月份`}
            placeholder="月"
            inputMode="numeric"
            maxLength={2}
            value={month}
            onChange={(e) => handleMonth(e.target.value)}
          />
        )}
        {showDay && (
          <input
            className="date-part day"
            aria-label={`${groupLabel}日`}
            placeholder="日"
            inputMode="numeric"
            maxLength={2}
            value={day}
            onChange={(e) => handleDay(e.target.value)}
          />
        )}
      </div>
    </div>
  )
}
