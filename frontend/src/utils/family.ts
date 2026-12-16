import type { ParentType, Relationship } from '../types'

export const CARD_W = 180
export const CARD_H = 220

export interface Rect { x: number; y: number; w: number; h: number }

export interface FamilyGroup {
  key: string
  parentIds: string[]
  parentType: ParentType
  childIds: string[]
  hasSpouse: boolean
}

export interface SpouseLine { x1: number; y1: number; x2: number; y2: number; midX: number; midY: number }

export interface FamilyGeometry {
  junctionX: number
  junctionY: number
  busY: number
  trunk: string
  bus: string
  branches: string[]
  labelX: number
  labelY: number
}

export function buildFamilyGroups(
  relationships: Relationship[],
  allRelationships: Relationship[] = relationships,
): FamilyGroup[] {
  // childId -> parentType -> parentIds[]
  const byChild = new Map<string, Map<ParentType, string[]>>()
  for (const r of relationships) {
    if (r.type !== 'parent_child' || !r.parentType) continue
    const type = r.parentType
    let byType = byChild.get(r.toPersonId)
    if (!byType) {
      byType = new Map()
      byChild.set(r.toPersonId, byType)
    }
    const parents = byType.get(type) ?? []
    if (!parents.includes(r.fromPersonId)) parents.push(r.fromPersonId)
    byType.set(type, parents)
  }

  const groups = new Map<string, FamilyGroup>()
  for (const [childId, byType] of byChild) {
    for (const [parentType, parentIdsRaw] of byType) {
      const parentIds = [...parentIdsRaw].sort()
      const key = `${parentType}:${parentIds.join('+')}`
      let g = groups.get(key)
      if (!g) {
        const hasSpouse =
          parentIds.length === 2 &&
          allRelationships.some(
            (r) =>
              r.type === 'spouse' &&
              ((r.fromPersonId === parentIds[0] && r.toPersonId === parentIds[1]) ||
                (r.fromPersonId === parentIds[1] && r.toPersonId === parentIds[0])),
          )
        g = { key, parentIds, parentType, childIds: [], hasSpouse }
        groups.set(key, g)
      }
      if (!g.childIds.includes(childId)) g.childIds.push(childId)
    }
  }
  return [...groups.values()].sort((a, b) => a.key.localeCompare(b.key))
}

export function rectFromPos(x: number, y: number): Rect {
  return { x, y, w: CARD_W, h: CARD_H }
}

function center(r: Rect): { x: number; y: number } {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 }
}

function edgeExit(c: { x: number; y: number }, tx: number, ty: number, r: Rect) {
  const dx = tx - c.x
  const dy = ty - c.y
  if (dx === 0 && dy === 0) return c
  const sx = dx !== 0 ? (r.w / 2) / Math.abs(dx) : Infinity
  const sy = dy !== 0 ? (r.h / 2) / Math.abs(dy) : Infinity
  const t = Math.min(sx, sy)
  return { x: c.x + dx * t, y: c.y + dy * t }
}

export function spouseLine(a: Rect, b: Rect): SpouseLine {
  const ca = center(a)
  const cb = center(b)
  const p1 = edgeExit(ca, cb.x, cb.y, a)
  const p2 = edgeExit(cb, ca.x, ca.y, b)
  return {
    x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y,
    midX: (p1.x + p2.x) / 2, midY: (p1.y + p2.y) / 2,
  }
}

function bottomCenter(r: Rect): { x: number; y: number } {
  return { x: r.x + r.w / 2, y: r.y + r.h }
}

export function familyGeometry(
  group: Pick<FamilyGroup, 'parentIds' | 'childIds' | 'hasSpouse'> &
    Partial<Pick<FamilyGroup, 'key' | 'parentType'>>,
  rects: Map<string, Rect>,
  _selectedOffset = 0,
): FamilyGeometry | null {
  const parentRects = group.parentIds.map((id) => rects.get(id)).filter((r): r is Rect => !!r)
  const childRects = group.childIds
    .map((id) => ({ id, rect: rects.get(id) }))
    .filter((x): x is { id: string; rect: Rect } => !!x.rect)
  if (parentRects.length === 0 || childRects.length === 0) return null

  let junctionX: number
  let junctionY: number
  if (parentRects.length === 1) {
    const bc = bottomCenter(parentRects[0])
    junctionX = bc.x
    junctionY = bc.y
  } else {
    const pA = parentRects[0]
    const pB = parentRects[1]
    if (group.hasSpouse) {
      const line = spouseLine(pA, pB)
      junctionX = line.midX
      junctionY = line.midY
    } else {
      const bA = bottomCenter(pA)
      const bB = bottomCenter(pB)
      junctionX = (bA.x + bB.x) / 2
      junctionY = (bA.y + bB.y) / 2
    }
  }

  const parentBottomY = Math.max(...parentRects.map((r) => r.y + r.h))
  const children = childRects
    .map(({ rect }) => ({ rect, cx: rect.x + rect.w / 2, topY: rect.y }))
    .sort((a, b) => a.cx - b.cx)
  const minChildTop = Math.min(...children.map((c) => c.topY))

  const busY =
    minChildTop > parentBottomY + 16
      ? (parentBottomY + minChildTop) / 2
      : minChildTop - 24

  const allX = [junctionX, ...children.map((c) => c.cx)]
  const minX = Math.min(...allX)
  const maxX = Math.max(...allX)

  const trunk = `M ${junctionX} ${junctionY} L ${junctionX} ${busY}`
  const bus = `M ${minX} ${busY} L ${maxX} ${busY}`
  const branches = children.map((c) => `M ${c.cx} ${busY} L ${c.cx} ${c.topY}`)

  return {
    junctionX, junctionY, busY, trunk, bus, branches,
    labelX: (minX + maxX) / 2,
    labelY: busY - 6,
  }
}
