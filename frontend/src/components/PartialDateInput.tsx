import { useId, useState } from 'react'
import { isValidPartialDate } from '../utils/dates'
import {
  assemble,
  fieldsFromValue,
  type DatePrecision,
  type PartialDateFields,
} from '../utils/partialDate'

interface Props {
  value: string
  onChange: (value: string) => void
  label?: string
  hint?: string
  ariaLabel?: string
  bare?: boolean
}

interface InputState {
  fields: PartialDateFields
  sourceValue: string
}

export default function PartialDateInput({
  value,
  onChange,
  label,
  hint,
  ariaLabel,
  bare = false,
}: Props) {
  const hintId = useId()
  // Lazy initialization ensures the first paint already shows an existing date.
  const [state, setState] = useState<InputState>(() => ({
    fields: fieldsFromValue(value),
    sourceValue: value,
  }))

  // Sync external value changes during render. When the parent echoes back a
  // value we emitted, keep the local draft so in-progress partial input (e.g.
  // typing "1990" one digit at a time) is not reset mid-edit.
  if (value !== state.sourceValue) {
    setState({ fields: fieldsFromValue(value), sourceValue: value })
  }

  const { fields } = state
  const { precision, year, month, day } = fields

  const apply = (nextFields: PartialDateFields, nextValue: string) => {
    setState({ fields: nextFields, sourceValue: nextValue })
    onChange(nextValue)
  }

  const handlePrecision = (next: DatePrecision) => {
    if (next === 'none') {
      apply({ precision: 'none', year: '', month: '', day: '' }, '')
      return
    }
    const nextFields = { ...fields, precision: next }
    apply(
      nextFields,
      assemble(next, nextFields.year, nextFields.month, nextFields.day),
    )
  }

  const handleYear = (raw: string) => {
    const nextYear = raw.replace(/\D/g, '').slice(0, 4)
    const nextFields = { ...fields, year: nextYear }
    apply(
      nextFields,
      assemble(nextFields.precision, nextYear, nextFields.month, nextFields.day),
    )
  }

  const handleMonth = (raw: string) => {
    const nextMonth = raw.replace(/\D/g, '').slice(0, 2)
    const nextFields = { ...fields, month: nextMonth }
    apply(
      nextFields,
      assemble(nextFields.precision, nextFields.year, nextMonth, nextFields.day),
    )
  }

  const handleDay = (raw: string) => {
    const nextDay = raw.replace(/\D/g, '').slice(0, 2)
    const nextFields = { ...fields, day: nextDay }
    apply(
      nextFields,
      assemble(nextFields.precision, nextFields.year, nextFields.month, nextDay),
    )
  }

  const groupLabel = ariaLabel ?? label ?? '日期'
  const showYear = precision !== 'none'
  const showMonth = precision === 'month' || precision === 'day'
  const showDay = precision === 'day'
  const invalid = value !== '' && !isValidPartialDate(value)

  const content = (
    <>
      <div
        className="partial-date"
        role="group"
        aria-label={groupLabel}
        aria-describedby={hint ? hintId : undefined}
      >
        <select
          aria-label={`${groupLabel}精度`}
          aria-describedby={hint ? hintId : undefined}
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
            aria-describedby={hint ? hintId : undefined}
            aria-invalid={invalid || undefined}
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
            aria-describedby={hint ? hintId : undefined}
            aria-invalid={invalid || undefined}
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
            aria-describedby={hint ? hintId : undefined}
            aria-invalid={invalid || undefined}
            placeholder="日"
            inputMode="numeric"
            maxLength={2}
            value={day}
            onChange={(e) => handleDay(e.target.value)}
          />
        )}
      </div>
      {hint && (
        <span id={hintId} className="form-hint">
          {hint}
        </span>
      )}
      {invalid && (
        <span className="form-hint partial-date-warning" role="alert">
          日期格式不完整或无效，请补全或重新选择
        </span>
      )}
    </>
  )

  if (bare) return content

  return (
    <div className="form-field partial-date-field">
      {label && <span className="form-label">{label}</span>}
      {content}
    </div>
  )
}
