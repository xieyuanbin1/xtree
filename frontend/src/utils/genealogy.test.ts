import { describe, expect, it } from 'vitest'
import { calcAgeText } from './dates'
import { formatDeathDateDisplay } from './lunar'
import { formatLatLng, isValidLatLng, parseLatLngInputs } from './map'
import { PARENT_TYPE_OPTIONS, parentRoleLabel, parentTypeOption } from './parentType'
import { parseOrderInput } from './relationship'

describe('address map helpers', () => {
  it('validates coordinates including boundaries', () => {
    expect(isValidLatLng(31.2304, 121.4737)).toBe(true)
    expect(isValidLatLng(-90, -180)).toBe(true)
    expect(isValidLatLng(90, 180)).toBe(true)
    expect(isValidLatLng(90.1, 0)).toBe(false)
    expect(isValidLatLng(0, 180.1)).toBe(false)
    expect(isValidLatLng(Number.NaN, 0)).toBe(false)
    expect(isValidLatLng(0, Number.POSITIVE_INFINITY)).toBe(false)
  })

  it('parses manual latitude/longitude inputs with friendly errors', () => {
    expect(parseLatLngInputs(' 31.2304 ', ' 121.4737 ')).toEqual({
      lat: 31.2304,
      lng: 121.4737,
      error: null,
    })
    expect(parseLatLngInputs('', '121')).toEqual({
      lat: null,
      lng: null,
      error: '请填写完整的纬度和经度',
    })
    expect(parseLatLngInputs('abc', '121')).toEqual({
      lat: null,
      lng: null,
      error: '经纬度格式不正确',
    })
    expect(parseLatLngInputs('91', '0')).toEqual({
      lat: null,
      lng: null,
      error: '纬度范围应为 -90 到 90',
    })
    expect(parseLatLngInputs('0', '-181')).toEqual({
      lat: null,
      lng: null,
      error: '经度范围应为 -180 到 180',
    })
  })

  it('formats coordinates with six decimals', () => {
    expect(formatLatLng(31.2304, 121.4737)).toBe('31.230400, 121.473700')
  })
})

describe('parent type helpers', () => {
  it('exposes all five parent types with short prefixes', () => {
    expect(PARENT_TYPE_OPTIONS.map((o) => o.value)).toEqual([
      'biological',
      'adoptive',
      'step',
      'foster',
      'heir',
    ])
    expect(parentTypeOption('step').edgeLabel).toBe('继')
    expect(parentTypeOption('foster').edgeLabel).toBe('寄')
    expect(parentTypeOption('heir').edgeLabel).toBe('嗣')
    expect(parentTypeOption('unknown')).toMatchObject({ value: 'biological', edgeLabel: '' })
  })

  it('builds role labels from type and role', () => {
    expect(parentRoleLabel('step', 'father')).toBe('继父')
    expect(parentRoleLabel('foster', 'mother')).toBe('寄养母')
    expect(parentRoleLabel('heir', 'father')).toBe('嗣父')
    expect(parentRoleLabel(null, null)).toBe('父母')
  })
})

describe('relationship order parsing', () => {
  it('accepts blank or 1-999 integers', () => {
    expect(parseOrderInput('', '配偶顺序')).toEqual({ value: null, error: null })
    expect(parseOrderInput(' 2 ', '配偶顺序')).toEqual({ value: 2, error: null })
    expect(parseOrderInput('999', '子女排行')).toEqual({ value: 999, error: null })
  })

  it('rejects invalid numbers, decimals and out-of-range values', () => {
    for (const raw of ['0', '1000', '1.5', '-1', 'abc']) {
      expect(parseOrderInput(raw, '子女排行')).toEqual({
        value: null,
        error: '子女排行应为 1-999 的整数',
      })
    }
  })
})

describe('death date calendar handling', () => {
  it('formats lunar death dates with leap month and solar conversion', () => {
    expect(formatDeathDateDisplay('2020-04-15', 'lunar', true)).toBe(
      '农历 2020年 闰四月 十五（公历 2020-06-06）',
    )
    expect(formatDeathDateDisplay('2020-08-15', 'solar', false)).toBe('2020-08-15')
    expect(formatDeathDateDisplay(null, 'lunar', false)).toBe('—')
  })

  it('uses lunar death date converted to solar when calculating age at death', () => {
    expect(
      calcAgeText('1950-01-01', '2020-04-15', true, new Date(2026, 0, 1), 'solar', false, 'lunar', true),
    ).toBe('享年 70 岁')
  })
})
