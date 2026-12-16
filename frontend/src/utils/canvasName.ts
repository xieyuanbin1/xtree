export const CANVAS_NAME_MAX_LENGTH = 50
export const CANVAS_NAME_ERROR = '请输入画布名称（1-50个字符）'

export type CanvasNameValidation =
  | { ok: true; value: string }
  | { ok: false; error: string }

export function validateCanvasName(raw: string): CanvasNameValidation {
  const value = raw.trim()
  const length = Array.from(value).length
  if (length < 1 || length > CANVAS_NAME_MAX_LENGTH) {
    return { ok: false, error: CANVAS_NAME_ERROR }
  }
  return { ok: true, value }
}
