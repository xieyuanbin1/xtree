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
      <path
        d={line.path}
        fill="none"
        stroke="transparent"
        strokeWidth={14}
        style={{ pointerEvents: 'stroke' }}
      />
      <path
        d={line.path}
        fill="none"
        className={className}
        strokeWidth={selected ? 3 : 2}
      />
    </g>
  )
}
