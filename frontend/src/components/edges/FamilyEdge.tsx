import { useMemo } from 'react'
import type { EdgeProps } from '@xyflow/react'
import { useShallow } from 'zustand/react/shallow'
import { useGraphStore } from '../../store/useGraphStore'
import {
  familyGeometry,
  rectFromPos,
  type FamilyGroup,
  type Rect,
} from '../../utils/family'
import { parentTypeOption } from '../../utils/parentType'

export default function FamilyEdge({ id, data }: EdgeProps) {
  const selected = useGraphStore((s) => s.selectedEdgeId === id)
  const group = data as unknown as FamilyGroup | undefined

  const coords = useGraphStore(
    useShallow((s) => {
      if (!group) return []
      const values: (number | null)[] = []
      for (const parentId of group.parentIds) {
        const person = s.persons[parentId]
        values.push(person ? person.x : null, person ? person.y : null)
      }
      for (const childId of group.childIds) {
        const person = s.persons[childId]
        values.push(person ? person.x : null, person ? person.y : null)
      }
      return values
    }),
  )

  const geometry = useMemo(() => {
    if (!group) return null
    const ids = [...group.parentIds, ...group.childIds]
    if (coords.length !== ids.length * 2) return null
    const rects = new Map<string, Rect>()
    for (let i = 0; i < ids.length; i++) {
      const x = coords[i * 2]
      const y = coords[i * 2 + 1]
      if (x === null || y === null) return null
      rects.set(ids[i], rectFromPos(x, y))
    }
    return familyGeometry(group, rects)
  }, [group, coords])

  if (!group || !geometry) return null

  const option = parentTypeOption(group.parentType)
  const className = [
    'edge',
    'family',
    option.value,
    selected ? 'selected' : '',
  ]
    .filter(Boolean)
    .join(' ')
  const strokeWidth = selected ? 2.5 : 1.5
  const paths = geometry.paths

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
      {option.edgeLabel && (
        <text
          x={geometry.labelX}
          y={geometry.labelY}
          textAnchor="middle"
          className={`edge-label ${option.value} ${selected ? 'selected' : ''}`}
        >
          {option.edgeLabel}
        </text>
      )}
    </g>
  )
}
