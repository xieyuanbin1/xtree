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

export const SPOUSE_CURVE_K = 0.4
export const FAMILY_CORNER_RADIUS = 14

export interface SpouseLine {
  x1: number
  y1: number
  x2: number
  y2: number
  c1x: number
  c1y: number
  c2x: number
  c2y: number
  path: string
  midX: number
  midY: number
}

export interface FamilyGeometry {
  junctionX: number
  junctionY: number
  busY: number
  paths: string[]
  minX: number
  maxX: number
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

type ExitSide = 'horizontal' | 'vertical'

function edgeExit(
  c: { x: number; y: number },
  tx: number,
  ty: number,
  r: Rect,
): { x: number; y: number; side: ExitSide } {
  const dx = tx - c.x
  const dy = ty - c.y
  if (dx === 0 && dy === 0) return { ...c, side: 'horizontal' }
  const sx = dx !== 0 ? (r.w / 2) / Math.abs(dx) : Infinity
  const sy = dy !== 0 ? (r.h / 2) / Math.abs(dy) : Infinity
  const t = Math.min(sx, sy)
  // sx <= sy  <=>  |dx| * r.h >= |dy| * r.w: the ray exits through a vertical side.
  const side: ExitSide = sx <= sy ? 'horizontal' : 'vertical'
  return { x: c.x + dx * t, y: c.y + dy * t, side }
}

export function spouseLine(a: Rect, b: Rect): SpouseLine {
  const ca = center(a)
  const cb = center(b)
  const exitA = edgeExit(ca, cb.x, cb.y, a)
  const exitB = edgeExit(cb, ca.x, ca.y, b)
  const x1 = exitA.x
  const y1 = exitA.y
  const x2 = exitB.x
  const y2 = exitB.y

  const horizontal = exitA.side === 'horizontal' || exitB.side === 'horizontal'
  let c1x: number
  let c1y: number
  let c2x: number
  let c2y: number
  if (horizontal) {
    const dx = x2 - x1
    c1x = x1 + SPOUSE_CURVE_K * dx
    c1y = y1
    c2x = x2 - SPOUSE_CURVE_K * dx
    c2y = y2
  } else {
    const dy = y2 - y1
    c1x = x1
    c1y = y1 + SPOUSE_CURVE_K * dy
    c2x = x2
    c2y = y2 - SPOUSE_CURVE_K * dy
  }

  return {
    x1, y1, x2, y2,
    c1x, c1y, c2x, c2y,
    path: `M ${x1} ${y1} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${x2} ${y2}`,
    // Symmetric controls keep the cubic midpoint at the endpoint midpoint.
    midX: (x1 + x2) / 2,
    midY: (y1 + y2) / 2,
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

  const paths = children.map(({ cx, topY }) => {
    const horiz = cx - junctionX
    const hDir = Math.sign(horiz)
    const hLen = Math.abs(horiz)
    if (hLen === 0) {
      // Aligned child: straight vertical from the junction to the child's top center.
      return `M ${junctionX} ${junctionY} L ${cx} ${topY}`
    }

    const v1 = busY - junctionY
    const v1Dir = Math.sign(v1)
    const v1Len = Math.abs(v1)
    const v2 = topY - busY
    const v2Dir = Math.sign(v2)
    const v2Len = Math.abs(v2)

    // Clamp each corner to half the horizontal run and the vertical segments so
    // close/degenerate layouts never overshoot or loop back.
    const maxR = Math.min(FAMILY_CORNER_RADIUS, hLen / 2)
    const r1 = Math.min(maxR, v1Len)
    const r2 = Math.min(maxR, v2Len)

    const parts = [`M ${junctionX} ${junctionY}`]
    if (r1 > 0) {
      if (r1 < v1Len) parts.push(`L ${junctionX} ${busY - v1Dir * r1}`)
      parts.push(`Q ${junctionX} ${busY} ${junctionX + hDir * r1} ${busY}`)
    }
    const busStartX = r1 > 0 ? junctionX + hDir * r1 : junctionX
    const busEndX = cx - hDir * r2
    if (busEndX !== busStartX) parts.push(`L ${busEndX} ${busY}`)
    if (r2 > 0) {
      parts.push(`Q ${cx} ${busY} ${cx} ${busY + v2Dir * r2}`)
    }
    if (r2 < v2Len) parts.push(`L ${cx} ${topY}`)
    return parts.join(' ')
  })

  return {
    junctionX, junctionY, busY, paths, minX, maxX,
    labelX: (minX + maxX) / 2,
    labelY: busY - 6,
  }
}
