import type { EdgeProps } from '@xyflow/react'
import { useGraphStore } from '../../store/useGraphStore'
import { rectFromPos, spouseLine } from '../../utils/family'

export interface SpouseEdgeData {
  relationshipId: string
  isDivorced: boolean
}

export default function SpouseEdge({ id, source, target, data }: EdgeProps) {
  const sourcePerson = useGraphStore((s) => s.persons[source])
  const targetPerson = useGraphStore((s) => s.persons[target])
  const selected = useGraphStore((s) => s.selectedEdgeId === id)
  const edgeData = data as unknown as SpouseEdgeData | undefined

  if (!sourcePerson || !targetPerson || !edgeData) return null

  const line = spouseLine(
    rectFromPos(sourcePerson.x, sourcePerson.y),
    rectFromPos(targetPerson.x, targetPerson.y),
  )
  const className = [
    'edge',
    'spouse',
    edgeData.isDivorced ? 'divorced' : '',
    selected ? 'selected' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <g>
      <line
        x1={line.x1}
        y1={line.y1}
        x2={line.x2}
        y2={line.y2}
        stroke="transparent"
        strokeWidth={14}
        style={{ pointerEvents: 'stroke' }}
      />
      <line
        x1={line.x1}
        y1={line.y1}
        x2={line.x2}
        y2={line.y2}
        className={className}
        strokeWidth={selected ? 3 : 2}
      />
    </g>
  )
}
