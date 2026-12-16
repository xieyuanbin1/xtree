import { useMemo } from 'react'
import type { EdgeProps } from '@xyflow/react'
import { useGraphStore } from '../../store/useGraphStore'
import {
  familyGeometry,
  rectFromPos,
  type FamilyGroup,
  type Rect,
} from '../../utils/family'

export default function FamilyEdge({ id, data }: EdgeProps) {
  const persons = useGraphStore((s) => s.persons)
  const selected = useGraphStore((s) => s.selectedEdgeId === id)
  const group = data as unknown as FamilyGroup | undefined

  const geometry = useMemo(() => {
    if (!group) return null
    const rects = new Map<string, Rect>()
    for (const p of Object.values(persons)) {
      rects.set(p.id, rectFromPos(p.x, p.y))
    }
    return familyGeometry(group, rects)
  }, [group, persons])

  if (!group || !geometry) return null

  const adoptive = group.parentType === 'adoptive'
  const className = [
    'edge',
    'family',
    adoptive ? 'adoptive' : 'biological',
    selected ? 'selected' : '',
  ]
    .filter(Boolean)
    .join(' ')
  const strokeWidth = selected ? 2.5 : 1.5
  const paths = [geometry.trunk, geometry.bus, ...geometry.branches]

  return (
    <g>
      {paths.map((d, index) => (
        <g key={index}>
          <path
            d={d}
            fill="none"
            stroke="transparent"
            strokeWidth={14}
            style={{ pointerEvents: 'stroke' }}
          />
          <path
            d={d}
            fill="none"
            className={className}
            strokeWidth={strokeWidth}
          />
        </g>
      ))}
      {adoptive && (
        <text
          x={geometry.labelX}
          y={geometry.labelY}
          textAnchor="middle"
          className={`edge-label ${selected ? 'selected' : ''}`}
        >
          养
        </text>
      )}
    </g>
  )
}
