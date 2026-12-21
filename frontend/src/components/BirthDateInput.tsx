import { useId, useState } from 'react'
import type { BirthCalendar } from '../types'
import {
  LUNAR_DAY_NAMES,
  LUNAR_MONTH_NAMES,
  lunarToSolar,
} from '../utils/lunar'
import {
  assemble,
  type DatePrecision,
  type PartialDateFields,
} from '../utils/partialDate'
import {
  BIRTH_CALENDAR_SWITCH_WARNING,
  getBirthDateError,
  lunarFieldsFromValue,
  switchBirthCalendar,
  type BirthDateValue,
} from '../utils/birthDate'
import PartialDateInput from './PartialDateInput'

interface Props {
  value: string
  calendar: BirthCalendar
  leapMonth: boolean
  onChange: (next: BirthDateValue) => void
  label?: string
  hint?: string
  fieldLabel?: string
}

interface DraftState {
  fields: PartialDateFields
  source: BirthDateValue
}

export default function BirthDateInput({
  value,
  calendar,
  leapMonth,
  onChange,
  label = '出生日期',
  hint,
  fieldLabel = '出生日期',
}: Props) {
  const hintId = useId()
  const [state, setState] = useState<DraftState>(() => ({
    fields: lunarFieldsFromValue(value),
    source: {
      birthDate: value,
      birthCalendar: calendar,
      birthLeapMonth: leapMonth,
    },
  }))
  const [conversionWarning, setConversionWarning] = useState(false)
  const [lunarNow] = useState(() => new Date())

  // Sync external changes during render, mirroring PartialDateInput. When the
  // parent echoes back a value we emitted (same source), keep the local draft
  // so partially typed lunar fields are not reset mid-edit.
  if (
    value !== state.source.birthDate ||
    calendar !== state.source.birthCalendar ||
    leapMonth !== state.source.birthLeapMonth
  ) {
    setState({
      fields: lunarFieldsFromValue(value),
      source: {
        birthDate: value,
        birthCalendar: calendar,
        birthLeapMonth: leapMonth,
      },
    })
    setConversionWarning(false)
  }

  const { fields } = state
  const { precision, year, month, day } = fields

  const emit = (next: BirthDateValue, nextFields?: PartialDateFields) => {
    setState({
      fields: nextFields ?? lunarFieldsFromValue(next.birthDate),
      source: next,
    })
    onChange(next)
  }

  const handleCalendar = (nextCalendar: BirthCalendar) => {
    if (nextCalendar === calendar) return
    const result = switchBirthCalendar(
      {
        birthDate: value,
        birthCalendar: calendar,
        birthLeapMonth: leapMonth,
      },
      nextCalendar,
    )
    setConversionWarning(result.warning)
    emit({
      birthDate: result.birthDate,
      birthCalendar: result.birthCalendar,
      birthLeapMonth: result.birthLeapMonth,
    })
  }

  const handleSolarChange = (nextDate: string) => {
    setConversionWarning(false)
    emit({
      birthDate: nextDate,
      birthCalendar: 'solar',
      birthLeapMonth: false,
    })
  }

  const emitLunar = (nextFields: PartialDateFields, nextLeap: boolean) => {
    const leapAllowed =
      nextFields.precision === 'month' || nextFields.precision === 'day'
    const nextLeapMonth = leapAllowed ? nextLeap : false
    setConversionWarning(false)
    emit(
      {
        birthDate: assemble(
          nextFields.precision,
          nextFields.year,
          nextFields.month,
          nextFields.day,
        ),
        birthCalendar: 'lunar',
        birthLeapMonth: nextLeapMonth,
      },
      nextFields,
    )
  }

  const handlePrecision = (next: DatePrecision) => {
    if (next === 'none') {
      emitLunar(
        { precision: 'none', year: '', month: '', day: '' },
        false,
      )
      return
    }
    const nextLeap = next === 'year' ? false : leapMonth
    emitLunar({ ...fields, precision: next }, nextLeap)
  }

  const handleYear = (raw: string) => {
    const nextYear = raw.replace(/\D/g, '').slice(0, 4)
    emitLunar({ ...fields, year: nextYear }, leapMonth)
  }

  const handleMonth = (raw: string) => {
    emitLunar({ ...fields, month: raw }, leapMonth)
  }

  const handleDay = (raw: string) => {
    emitLunar({ ...fields, day: raw }, leapMonth)
  }

  const lunarError =
    calendar === 'lunar' ? getBirthDateError(value, 'lunar', leapMonth, lunarNow, fieldLabel) : null
  const solarPreview =
    calendar === 'lunar' && !lunarError ? lunarToSolar(value, leapMonth) : null
  const showYear = precision !== 'none'
  const showMonth = precision === 'month' || precision === 'day'
  const showDay = precision === 'day'
  const showLeapToggle = showMonth || showDay

  return (
    <div className="form-field birth-date-input">
      <span className="form-label">{label}</span>
      <div
        className="calendar-toggle"
        role="group"
        aria-label={fieldLabel === '出生日期' ? '出生历法' : `${fieldLabel}历法`}
      >
        <button
          type="button"
          className={calendar === 'solar' ? 'active' : ''}
          aria-pressed={calendar === 'solar'}
          onClick={() => handleCalendar('solar')}
        >
          公历
        </button>
        <button
          type="button"
          className={calendar === 'lunar' ? 'active' : ''}
          aria-pressed={calendar === 'lunar'}
          onClick={() => handleCalendar('lunar')}
        >
          农历
        </button>
      </div>
      {calendar === 'solar' ? (
        <PartialDateInput
          bare
          ariaLabel={label}
          value={value}
          onChange={handleSolarChange}
        />
      ) : (
        <>
          <div
            className="lunar-fields"
            role="group"
            aria-label={label}
            aria-describedby={hint ? hintId : undefined}
          >
            <select
              className="lunar-precision"
              aria-label={`${label}精度`}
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
                className="lunar-year"
                aria-label={`${label}农历年份`}
                aria-invalid={lunarError ? true : undefined}
                placeholder="年"
                inputMode="numeric"
                maxLength={4}
                value={year}
                onChange={(e) => handleYear(e.target.value)}
              />
            )}
            {showMonth && (
              <select
                className="lunar-month"
                aria-label={`${label}农历月份`}
                aria-invalid={lunarError ? true : undefined}
                value={month}
                onChange={(e) => handleMonth(e.target.value)}
              >
                <option value="">请选择月</option>
                {LUNAR_MONTH_NAMES.map((name, index) => (
                  <option key={name} value={String(index + 1)}>
                    {name}
                  </option>
                ))}
              </select>
            )}
            {showDay && (
              <select
                className="lunar-day"
                aria-label={`${label}农历日期`}
                aria-invalid={lunarError ? true : undefined}
                value={day}
                onChange={(e) => handleDay(e.target.value)}
              >
                <option value="">请选择日</option>
                {LUNAR_DAY_NAMES.map((name, index) => (
                  <option key={name} value={String(index + 1)}>
                    {name}
                  </option>
                ))}
              </select>
            )}
          </div>
          {showLeapToggle && (
            <label className="checkbox-field leap-month-toggle">
              <input
                type="checkbox"
                checked={leapMonth}
                onChange={(e) => emitLunar(fields, e.target.checked)}
              />
              <span>闰月</span>
            </label>
          )}
        </>
      )}
      {conversionWarning && (
        <span className="form-hint birth-date-warning" role="status">
          {BIRTH_CALENDAR_SWITCH_WARNING}
        </span>
      )}
      {solarPreview && (
        <span className="form-hint date-preview">对应公历 {solarPreview}</span>
      )}
      {lunarError && (
        <span className="form-hint birth-date-error" role="alert">
          {lunarError}
        </span>
      )}
      {hint && (
        <span id={hintId} className="form-hint">
          {hint}
        </span>
      )}
    </div>
  )
}
