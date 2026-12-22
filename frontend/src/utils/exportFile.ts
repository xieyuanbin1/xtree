export type ExportScope = 'canvas' | 'all'

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

const FORBIDDEN_FILENAME_CHARS = '\\/:*?"<>|'

export function sanitizeFilenamePart(raw: string): string {
  const cleaned = Array.from(raw)
    .map((ch) => {
      const code = ch.codePointAt(0) ?? 0
      if (code < 0x20 || code === 0x7f || FORBIDDEN_FILENAME_CHARS.includes(ch)) {
        return '_'
      }
      return /\s/.test(ch) ? ' ' : ch
    })
    .join('')
    .replace(/ +/g, ' ')
    .trim()
  return Array.from(cleaned)
    .slice(0, 40)
    .join('')
    .replace(/^[.\s]+|[.\s]+$/g, '')
}

function buildBaseFilename(scope: ExportScope, canvasName?: string, date: Date = new Date()): string {
  const stamp =
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}` +
    `-${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`
  if (scope === 'all') return `xtree-all-${stamp}`
  const part = sanitizeFilenamePart(canvasName ?? '')
  return part ? `xtree-${part}-${stamp}` : `xtree-canvas-${stamp}`
}

export function buildExportFilename(
  scope: ExportScope,
  canvasName?: string,
  date: Date = new Date(),
): string {
  return `${buildBaseFilename(scope, canvasName, date)}.json`
}

export function buildExportZipFilename(
  scope: ExportScope,
  canvasName?: string,
  date: Date = new Date(),
): string {
  return `${buildBaseFilename(scope, canvasName, date)}.zip`
}
