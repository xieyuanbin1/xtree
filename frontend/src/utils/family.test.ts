import { describe, expect, it } from 'vitest'
import type { Relationship } from '../types'
import {
  CARD_H, CARD_W, FAMILY_CORNER_RADIUS, SPOUSE_CURVE_K,
  buildFamilyGroups, familyGeometry, spouseLine, type Rect,
} from './family'

const rel = (partial: Partial<Relationship>): Relationship => ({
  id: Math.random().toString(), canvasId: 'c1', type: 'parent_child', fromPersonId: '', toPersonId: '',
  isDivorced: false, marriageDate: null, divorceDate: null,
  parentType: 'biological', parentRole: 'father',
  childOrder: null, spouseOrder: null,
  createdAt: '', updatedAt: '', ...partial,
})

const numbers = (d: string): number[] =>
  (d.match(/-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi) ?? []).map(Number)

const cubicMid = (p0: number, p1: number, p2: number, p3: number) =>
  (p0 + 3 * p1 + 3 * p2 + p3) / 8

describe('buildFamilyGroups', () => {
  it('groups siblings sharing the same parent set and type', () => {
    const rels = [
      rel({ fromPersonId: 'f', toPersonId: 'c1', parentRole: 'father' }),
      rel({ fromPersonId: 'm', toPersonId: 'c1', parentRole: 'mother' }),
      rel({ fromPersonId: 'f', toPersonId: 'c2', parentRole: 'father' }),
      rel({ fromPersonId: 'm', toPersonId: 'c2', parentRole: 'mother' }),
      rel({ fromPersonId: 'f', toPersonId: 'c3', parentRole: 'father' }),
    ]
    const groups = buildFamilyGroups(rels, [])
    expect(groups).toHaveLength(2)
    const couple = groups.find(g => g.parentIds.length === 2)!
    expect(couple).toMatchObject({ parentIds: ['f', 'm'], parentType: 'biological', childIds: ['c1', 'c2'] })
    const single = groups.find(g => g.parentIds.length === 1)!
    expect(single).toMatchObject({ parentIds: ['f'], childIds: ['c3'] })
  })

  it('splits bio and adoptive groups and detects spouse relation', () => {
    const rels = [
      rel({ fromPersonId: 'f', toPersonId: 'c1', parentRole: 'father' }),
      rel({ fromPersonId: 'm', toPersonId: 'c1', parentRole: 'mother' }),
      rel({ fromPersonId: 'af', toPersonId: 'c1', parentRole: 'father', parentType: 'adoptive' }),
      rel({ fromPersonId: 'am', toPersonId: 'c1', parentRole: 'mother', parentType: 'adoptive' }),
      rel({ id: 's1', type: 'spouse', fromPersonId: 'f', toPersonId: 'm' }),
    ]
    const groups = buildFamilyGroups(rels, rels)
    expect(groups).toHaveLength(2)
    const bio = groups.find(g => g.parentType === 'biological')!
    const adoptive = groups.find(g => g.parentType === 'adoptive')!
    expect(bio.hasSpouse).toBe(true)
    expect(adoptive.hasSpouse).toBe(false)
    expect(adoptive.parentIds).toEqual(['af', 'am'])
  })
})

describe('spouseLine', () => {
  const rect = (x: number, y: number): Rect => ({ x, y, w: CARD_W, h: CARD_H })

  it('clips the spouse curve at card edges and keeps the midpoint at the endpoint midpoint', () => {
    const line = spouseLine(rect(0, 0), rect(300, 0))
    expect(line).toMatchObject({
      x1: CARD_W, y1: CARD_H / 2, x2: 300, y2: CARD_H / 2,
      midX: (CARD_W + 300) / 2, midY: CARD_H / 2,
    })
    const [x1, y1, c1x, c1y, c2x, c2y, x2, y2] = numbers(line.path)
    expect(line.path).toMatch(/^M .+ C .+, .+, .+$/)
    expect([x1, y1, c1x, c1y, c2x, c2y, x2, y2]).toEqual([line.x1, line.y1, line.c1x, line.c1y, line.c2x, line.c2y, line.x2, line.y2])
    expect(line.midX).toBeCloseTo((x1 + x2) / 2)
    expect(line.midY).toBeCloseTo((y1 + y2) / 2)
    expect(cubicMid(x1, c1x, c2x, x2)).toBeCloseTo(line.midX)
    expect(cubicMid(y1, c1y, c2y, y2)).toBeCloseTo(line.midY)
  })

  it('exports the exact horizontal control points for same-row cards (straight line)', () => {
    const line = spouseLine(rect(0, 0), rect(300, 0))
    expect(line).toMatchObject({
      x1: 180, y1: 110, x2: 300, y2: 110,
      c1x: 180 + SPOUSE_CURVE_K * 120, c1y: 110,
      c2x: 300 - SPOUSE_CURVE_K * 120, c2y: 110,
    })
    expect(line.path).toBe(`M 180 110 C 228 110, 252 110, 300 110`)
    // All control/end points share y: rendered straight.
    expect(new Set(numbers(line.path).filter((_, i) => i % 2 === 1))).toEqual(new Set([110]))
  })

  it('uses horizontal controls for side exits even when cards are slanted', () => {
    const line = spouseLine(rect(0, 0), rect(300, 100))
    expect(line.y1).not.toBe(line.y2)
    expect(line.c1y).toBe(line.y1)
    expect(line.c2y).toBe(line.y2)
    expect(line.c1x).toBeCloseTo(line.x1 + SPOUSE_CURVE_K * (line.x2 - line.x1))
    expect(line.c2x).toBeCloseTo(line.x2 - SPOUSE_CURVE_K * (line.x2 - line.x1))
    const [x1, y1, c1x, c1y, c2x, c2y, x2, y2] = numbers(line.path)
    expect(cubicMid(y1, c1y, c2y, y2)).toBeCloseTo(line.midY)
    expect(cubicMid(x1, c1x, c2x, x2)).toBeCloseTo(line.midX)
    expect(line.midX).toBeCloseTo((x1 + x2) / 2)
    expect(line.midY).toBeCloseTo((y1 + y2) / 2)
  })

  it('clips and uses vertical controls for same-column cards (straight line)', () => {
    const line = spouseLine(rect(0, 0), rect(0, 300))
    expect(line).toMatchObject({
      x1: CARD_W / 2, y1: CARD_H, x2: CARD_W / 2, y2: 300,
      midX: CARD_W / 2, midY: (CARD_H + 300) / 2,
    })
    expect(line.c1x).toBe(line.x1)
    expect(line.c2x).toBe(line.x2)
    expect(line.c1y).toBeCloseTo(line.y1 + SPOUSE_CURVE_K * (line.y2 - line.y1))
    expect(line.c2y).toBeCloseTo(line.y2 - SPOUSE_CURVE_K * (line.y2 - line.y1))
    expect(new Set(numbers(line.path).filter((_, i) => i % 2 === 0))).toEqual(new Set([CARD_W / 2]))
    expect(cubicMid(line.y1, line.c1y, line.c2y, line.y2)).toBeCloseTo(line.midY)
  })

  it('uses vertical controls for top/bottom exits when cards are mostly stacked', () => {
    const line = spouseLine(rect(0, 0), rect(40, 400))
    expect(line.c1x).toBe(line.x1)
    expect(line.c2x).toBe(line.x2)
    expect(line.c1y).toBeCloseTo(line.y1 + SPOUSE_CURVE_K * (line.y2 - line.y1))
    expect(line.c2y).toBeCloseTo(line.y2 - SPOUSE_CURVE_K * (line.y2 - line.y1))
    expect(cubicMid(line.x1, line.c1x, line.c2x, line.x2)).toBeCloseTo(line.midX)
    expect(cubicMid(line.y1, line.c1y, line.c2y, line.y2)).toBeCloseTo(line.midY)
  })

  it('stays finite for coincident cards', () => {
    const line = spouseLine(rect(0, 0), rect(0, 0))
    expect(numbers(line.path).every(Number.isFinite)).toBe(true)
    expect(line.midX).toBe(CARD_W / 2)
    expect(line.midY).toBe(CARD_H / 2)
  })
})

describe('familyGeometry', () => {
  const rect = (x: number, y: number): Rect => ({ x, y, w: CARD_W, h: CARD_H })
  const couple = (childIds: string[]) => ({
    parentIds: ['f', 'm'], parentType: 'biological' as const, childIds, hasSpouse: true, key: 'k',
  })

  const assertInBounds = (
    d: string,
    xMin: number, xMax: number, yMin: number, yMax: number,
  ) => {
    const vals = numbers(d)
    expect(vals.length).toBeGreaterThan(0)
    expect(vals.every(Number.isFinite)).toBe(true)
    expect(d).not.toContain('NaN')
    for (let i = 0; i < vals.length; i += 2) {
      expect(vals[i]).toBeGreaterThanOrEqual(xMin - 1e-9)
      expect(vals[i]).toBeLessThanOrEqual(xMax + 1e-9)
      expect(vals[i + 1]).toBeGreaterThanOrEqual(yMin - 1e-9)
      expect(vals[i + 1]).toBeLessThanOrEqual(yMax + 1e-9)
    }
  }

  it('builds rounded child paths sharing the stem and bus', () => {
    const rects = new Map<string, Rect>([
      ['f', rect(0, 0)], ['m', rect(300, 0)], ['c1', rect(0, 400)], ['c2', rect(300, 400)],
    ])
    const g = familyGeometry(couple(['c1', 'c2']), rects, 0)!
    expect(g.junctionX).toBe((CARD_W + 300) / 2)
    expect(g.junctionY).toBe(CARD_H / 2)
    expect(g.busY).toBe((CARD_H + 400) / 2)
    expect(g.minX).toBe(CARD_W / 2)
    expect(g.maxX).toBe(300 + CARD_W / 2)
    expect(g.labelX).toBe((g.minX + g.maxX) / 2)
    expect(g.labelY).toBe(g.busY - 6)
    expect(g.paths).toEqual([
      `M 240 110 L 240 296 Q 240 310 226 310 L 104 310 Q 90 310 90 324 L 90 400`,
      `M 240 110 L 240 296 Q 240 310 254 310 L 376 310 Q 390 310 390 324 L 390 400`,
    ])
    for (const d of g.paths) {
      expect(d.startsWith(`M ${g.junctionX} ${g.junctionY} `)).toBe(true)
      expect(d).toContain(' Q ')
      assertInBounds(d, g.minX, g.maxX, Math.min(g.junctionY, g.busY, 400), Math.max(g.junctionY, g.busY, 400))
    }
    // Round-corner radius is clamped to FAMILY_CORNER_RADIUS.
    expect(g.paths[0]).toContain(`Q 240 310 ${240 - FAMILY_CORNER_RADIUS} 310`)
  })

  it('uses virtual midpoint of bottom anchors when parents have no spouse relation', () => {
    const rects = new Map<string, Rect>([
      ['f', rect(0, 0)], ['m', rect(300, 0)], ['c1', rect(100, 400)],
    ])
    const g = familyGeometry(
      { parentIds: ['f', 'm'], parentType: 'biological', childIds: ['c1'], hasSpouse: false, key: 'k' },
      rects, 0,
    )!
    expect(g.junctionX).toBe((CARD_W / 2 + 300 + CARD_W / 2) / 2)
    expect(g.junctionY).toBe(CARD_H)
    const [x1, y1] = numbers(g.paths[0])
    expect([x1, y1]).toEqual([g.junctionX, g.junctionY])
    const last = numbers(g.paths[0]).slice(-2)
    expect(last).toEqual([100 + CARD_W / 2, 400])
  })

  it('renders a straight vertical path when the only child is aligned with the junction', () => {
    const rects = new Map<string, Rect>([
      ['f', rect(0, 0)], ['c1', rect(0, 400)],
    ])
    const g = familyGeometry(
      { parentIds: ['f'], parentType: 'biological', childIds: ['c1'], hasSpouse: false, key: 'k' },
      rects, 0,
    )!
    expect(g.junctionX).toBe(CARD_W / 2)
    expect(g.junctionY).toBe(CARD_H)
    expect(g.paths).toEqual([`M ${CARD_W / 2} ${CARD_H} L ${CARD_W / 2} 400`])
    expect(g.labelX).toBe(CARD_W / 2)
  })

  it('builds a single rounded branch for an off-center only child', () => {
    const rects = new Map<string, Rect>([
      ['f', rect(0, 0)], ['c1', rect(100, 400)],
    ])
    const g = familyGeometry(
      { parentIds: ['f'], parentType: 'biological', childIds: ['c1'], hasSpouse: false, key: 'k' },
      rects, 0,
    )!
    expect(g.paths).toEqual([
      `M 90 220 L 90 296 Q 90 310 104 310 L 176 310 Q 190 310 190 324 L 190 400`,
    ])
    expect(g.labelX).toBe((90 + 190) / 2)
    expect(g.labelY).toBe(310 - 6)
  })

  it('skips the first corner cleanly when busY equals junctionY', () => {
    const rects = new Map<string, Rect>([
      ['f', rect(0, 0)], ['m', rect(300, 0)], ['c1', rect(100, 134)],
    ])
    const g = familyGeometry(couple(['c1']), rects, 0)!
    expect(g.junctionY).toBe(CARD_H / 2)
    expect(g.busY).toBe(g.junctionY)
    expect(g.paths).toEqual([`M 240 110 L 204 110 Q 190 110 190 124 L 190 134`])
    expect(g.paths[0].match(/ Q /g)).toHaveLength(1)
    assertInBounds(g.paths[0], 190, 240, 110, 134)
  })

  it('uses sign-aware corners when the bus is above the junction and the child is above', () => {
    const rects = new Map<string, Rect>([
      ['f', rect(0, 0)], ['c1', rect(100, -200)],
    ])
    const g = familyGeometry(
      { parentIds: ['f'], parentType: 'biological', childIds: ['c1'], hasSpouse: false, key: 'k' },
      rects, 0,
    )!
    expect(g.junctionY).toBe(220)
    expect(g.busY).toBe(-224)
    expect(g.busY).toBeLessThan(g.junctionY)
    expect(g.paths).toEqual([
      `M 90 220 L 90 -210 Q 90 -224 104 -224 L 176 -224 Q 190 -224 190 -210 L 190 -200`,
    ])
    expect(g.paths[0]).toContain(' Q ')
    assertInBounds(g.paths[0], 90, 190, -224, 220)
  })

  it('clamps corners for close, tilted child positions without NaN or overshoot', () => {
    const rects = new Map<string, Rect>([
      ['f', rect(0, 0)], ['m', rect(300, 0)], ['c1', rect(140, 130)],
    ])
    const g = familyGeometry(couple(['c1']), rects, 0)!
    expect(g.junctionX).toBe(240)
    expect(g.junctionY).toBe(110)
    expect(g.busY).toBe(106)
    expect(g.busY).toBeLessThan(g.junctionY)
    const d = g.paths[0]
    expect(d).toBe(`M 240 110 Q 240 106 236 106 L 235 106 Q 230 106 230 111 L 230 130`)
    expect(numbers(d).every(Number.isFinite)).toBe(true)
    assertInBounds(d, 230, 240, 106, 130)
    // Corner radii clamp to the vertical stem (4) and to half the horizontal run (5).
    const r1 = 240 - Number(d.match(/Q 240 106 (\d+(?:\.\d+)?)/)![1])
    const r2 = Number(d.match(/Q 230 106 230 (\d+(?:\.\d+)?)/)![1]) - 106
    expect(r1).toBe(4)
    expect(r2).toBe(5)
  })

  it('handles a child one pixel off the junction without looping backwards', () => {
    const rects = new Map<string, Rect>([
      ['f', rect(0, 0)], ['m', rect(300, 0)], ['c1', rect(149, 400)],
    ])
    const g = familyGeometry(couple(['c1']), rects, 0)!
    const d = g.paths[0]
    const cx = 149 + CARD_W / 2
    expect(cx).toBe(239)
    expect(g.junctionX).toBe(240)
    // Both corner radii clamp to hLen / 2 = 0.5, leaving no horizontal bus segment.
    expect(d).toBe(`M 240 110 L 240 309.5 Q 240 310 239.5 310 Q 239 310 239 310.5 L 239 400`)
    expect(numbers(d).every(Number.isFinite)).toBe(true)
    assertInBounds(d, 239, 240, 110, 400)
    expect(d).not.toContain('NaN')
  })

  it('keeps all children starting at the junction and ending at their top centers', () => {
    const rects = new Map<string, Rect>([
      ['f', rect(0, 0)], ['m', rect(300, 0)],
      ['c1', rect(-100, 380)], ['c2', rect(120, 520)], ['c3', rect(360, 440)],
    ])
    const g = familyGeometry(couple(['c1', 'c2', 'c3']), rects, 0)!
    expect(g.paths).toHaveLength(3)
    const expectedEnds: [number, number][] = [
      [-100 + CARD_W / 2, 380],
      [120 + CARD_W / 2, 520],
      [360 + CARD_W / 2, 440],
    ]
    g.paths.forEach((d, i) => {
      expect(d.startsWith(`M ${g.junctionX} ${g.junctionY} `)).toBe(true)
      expect(numbers(d).slice(-2)).toEqual(expectedEnds[i])
      expect(d).toContain(`Q ${g.junctionX} ${g.busY}`)
      expect(d).toContain(` ${g.busY} `)
      assertInBounds(
        d,
        Math.min(g.junctionX, expectedEnds[i][0]),
        Math.max(g.junctionX, expectedEnds[i][0]),
        Math.min(g.junctionY, g.busY, expectedEnds[i][1]),
        Math.max(g.junctionY, g.busY, expectedEnds[i][1]),
      )
    })
    expect(g.minX).toBe(-100 + CARD_W / 2)
    expect(g.maxX).toBe(360 + CARD_W / 2)
  })
})
