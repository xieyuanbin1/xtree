import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import type { Person } from '../types'
import { useGraphStore } from '../store/useGraphStore'
import { calcAgeText } from '../utils/dates'
import DefaultAvatar from '../assets/defaultAvatar'

export type PersonNodeData = { person: Person }
export type PersonNode = Node<PersonNodeData, 'person'>

const GENDER_LABEL: Record<Person['gender'], string> = {
  male: '男',
  female: '女',
  unknown: '未知',
}

export default function PersonCardNode({
  id,
  data,
  isConnectable,
  dragging,
}: NodeProps<PersonNode>) {
  const selected = useGraphStore((s) => s.selectedPersonId === id)
  const { person } = data
  const {
    name, avatarUrl, gender, birthDate, deathDate, isDeceased,
    birthCalendar, birthLeapMonth,
  } = person
  const ageText = calcAgeText(
    birthDate, deathDate, isDeceased, undefined, birthCalendar, birthLeapMonth,
  )
  const label = `${name}，${GENDER_LABEL[gender]}，${ageText}${isDeceased ? '，已故' : ''}`

  return (
    <div
      className={`person-card gender-${gender} ${isDeceased ? 'deceased' : ''} ${selected ? 'selected' : ''} ${dragging ? 'dragging' : ''}`}
      role="group"
      aria-label={label}
    >
      <div className="person-avatar">
        {avatarUrl ? (
          <img src={avatarUrl} alt="" draggable={false} />
        ) : (
          <DefaultAvatar />
        )}
      </div>
      <div className="person-name" title={name}>
        {name}
      </div>
      <div className="person-info">
        {GENDER_LABEL[gender]} · {ageText}
      </div>

      <Handle
        type="target"
        id="center-tgt"
        position={Position.Top}
        isConnectable={false}
        className="center-handle"
      />
      <Handle
        type="source"
        id="center-src"
        position={Position.Bottom}
        isConnectable={false}
        className="center-handle"
      />
      <Handle
        type="source"
        id="conn-top"
        position={Position.Top}
        isConnectable={isConnectable}
        className="connect-handle"
      />
      <Handle
        type="source"
        id="conn-right"
        position={Position.Right}
        isConnectable={isConnectable}
        className="connect-handle"
      />
      <Handle
        type="source"
        id="conn-bottom"
        position={Position.Bottom}
        isConnectable={isConnectable}
        className="connect-handle"
      />
      <Handle
        type="source"
        id="conn-left"
        position={Position.Left}
        isConnectable={isConnectable}
        className="connect-handle"
      />
    </div>
  )
}
