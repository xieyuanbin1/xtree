import { describe, expect, it } from 'vitest'
import { buildExportFilename, buildExportZipFilename, sanitizeFilenamePart } from './exportFile'

describe('export filename helpers', () => {
  it('sanitizes unsafe filename characters and trims whitespace', () => {
    expect(sanitizeFilenamePart(' 家谱/2026:第一版? ')).toBe('家谱_2026_第一版_')
    expect(sanitizeFilenamePart('a\\b*c"d<e>f|g')).toBe('a_b_c_d_e_f_g')
    expect(sanitizeFilenamePart('...  ')).toBe('')
    expect(sanitizeFilenamePart('字'.repeat(60))).toHaveLength(40)
  })

  it('builds canvas and full export filenames with timestamps', () => {
    const date = new Date(2026, 11, 21, 9, 5, 7)
    expect(buildExportFilename('canvas', '我的/画布', date)).toBe(
      'xtree-我的_画布-20261221-090507.json',
    )
    expect(buildExportFilename('canvas', '', date)).toBe('xtree-canvas-20261221-090507.json')
    expect(buildExportFilename('all', '忽略', date)).toBe('xtree-all-20261221-090507.json')
    expect(buildExportZipFilename('canvas', '我的/画布', date)).toBe(
      'xtree-我的_画布-20261221-090507.zip',
    )
    expect(buildExportZipFilename('all', '忽略', date)).toBe('xtree-all-20261221-090507.zip')
  })
})
