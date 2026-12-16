import { describe, expect, it } from 'vitest'
import {
  CANVAS_NAME_ERROR,
  CANVAS_NAME_MAX_LENGTH,
  validateCanvasName,
} from './canvasName'

describe('validateCanvasName', () => {
  it('trims surrounding whitespace and returns the trimmed value', () => {
    expect(validateCanvasName('  我的画布  ')).toEqual({ ok: true, value: '我的画布' })
    expect(validateCanvasName('\t 家族\t')).toEqual({ ok: true, value: '家族' })
  })

  it('rejects empty and whitespace-only names', () => {
    expect(validateCanvasName('')).toEqual({ ok: false, error: CANVAS_NAME_ERROR })
    expect(validateCanvasName('   \t\n  ')).toEqual({
      ok: false,
      error: CANVAS_NAME_ERROR,
    })
  })

  it('accepts names of exactly 1 and 50 characters', () => {
    expect(validateCanvasName('a')).toEqual({ ok: true, value: 'a' })
    const fifty = '画'.repeat(CANVAS_NAME_MAX_LENGTH)
    expect(validateCanvasName(fifty)).toEqual({ ok: true, value: fifty })
  })

  it('rejects names longer than 50 characters', () => {
    expect(validateCanvasName('a'.repeat(CANVAS_NAME_MAX_LENGTH + 1))).toEqual({
      ok: false,
      error: CANVAS_NAME_ERROR,
    })
    expect(validateCanvasName('画'.repeat(CANVAS_NAME_MAX_LENGTH + 1))).toEqual({
      ok: false,
      error: CANVAS_NAME_ERROR,
    })
  })

  it('counts Chinese characters and other runes individually', () => {
    const fiftyChinese = '家族画布'.repeat(12) + '一二'
    expect(Array.from(fiftyChinese).length).toBe(50)
    expect(validateCanvasName(`  ${fiftyChinese}  `)).toEqual({
      ok: true,
      value: fiftyChinese,
    })
    expect(validateCanvasName(`${fiftyChinese}三`)).toEqual({
      ok: false,
      error: CANVAS_NAME_ERROR,
    })
    const fiftyEmoji = '😀'.repeat(50)
    expect(validateCanvasName(fiftyEmoji)).toEqual({ ok: true, value: fiftyEmoji })
    expect(validateCanvasName('😀'.repeat(51))).toEqual({
      ok: false,
      error: CANVAS_NAME_ERROR,
    })
  })
})
