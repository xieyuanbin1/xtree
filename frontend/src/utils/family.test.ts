import { describe, expect, it } from 'vitest'
import type { Relationship } from '../types'
import { CARD_H, CARD_W, buildFamilyGroups, familyGeometry, spouseLine, type Rect } from './family'

const rel = (partial: Partial<Relationship>): Relationship => ({
  id: Math.random().toString(), canvasId: 'c1', type: 'parent_child', fromPersonId: '', toPersonId: '',
  isDivorced: false, marriageDate: null, divorceDate: null,
  parentType: 'biological', parentRole: 'father',
  createdAt: '', updatedAt: '', ...partial,
})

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

describe('geometry', () => {
  const rect = (x: number, y: number): Rect => ({ x, y, w: CARD_W, h: CARD_H })

  it('clips spouse line at card edges', () => {
    const line = spouseLine(rect(0, 0), rect(300, 0))
    expect(line).toEqual({ x1: CARD_W, y1: CARD_H / 2, x2: 300, y2: CARD_H / 2, midX: (CARD_W + 300) / 2, midY: CARD_H / 2 })
  })

  it('computes family geometry with shared bus', () => {
    const rects = new Map<string, Rect>([
      ['f', rect(0, 0)], ['m', rect(300, 0)], ['c1', rect(0, 400)], ['c2', rect(300, 400)],
    ])
    const g = familyGeometry(
      { parentIds: ['f', 'm'], parentType: 'biological', childIds: ['c1', 'c2'], hasSpouse: true, key: 'k' },
      rects,
      0,
    )!
    expect(g.junctionX).toBe((CARD_W + 300) / 2)
    expect(g.busY).toBe((CARD_H + 400) / 2)
    expect(g.branches).toEqual([
      `M ${CARD_W / 2} ${g.busY} L ${CARD_W / 2} 400`,
      `M ${300 + CARD_W / 2} ${g.busY} L ${300 + CARD_W / 2} 400`,
    ])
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
  })
})
