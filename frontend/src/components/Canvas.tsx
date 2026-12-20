import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  ReactFlow,
  useReactFlow,
  type Edge,
  type EdgeMouseHandler,
  type NodeMouseHandler,
  type OnConnect,
  type OnNodesChange,
  type OnNodeDrag,
} from '@xyflow/react'
import { useGraphStore } from '../store/useGraphStore'
import type { Person } from '../types'
import { buildFamilyGroups } from '../utils/family'
import PersonCardNode, { type PersonNode } from './PersonCardNode'
import ConfirmDialog from './ConfirmDialog'
import SpouseEdge from './edges/SpouseEdge'
import FamilyEdge from './edges/FamilyEdge'
import EmptyState from './EmptyState'

const nodeTypes = { person: PersonCardNode }
const edgeTypes = { spouse: SpouseEdge, family: FamilyEdge }

function sameCardData(a: Person, b: Person): boolean {
  return (
    a.name === b.name &&
    a.avatarUrl === b.avatarUrl &&
    a.gender === b.gender &&
    a.birthDate === b.birthDate &&
    a.birthCalendar === b.birthCalendar &&
    a.birthLeapMonth === b.birthLeapMonth &&
    a.deathDate === b.deathDate &&
    a.isDeceased === b.isDeceased &&
    a.address === b.address &&
    a.occupation === b.occupation &&
    a.createdAt === b.createdAt &&
    a.updatedAt === b.updatedAt
  )
}

function createPersonNode(person: Person): PersonNode {
  return {
    id: person.id,
    type: 'person',
    position: { x: person.x, y: person.y },
    data: { person },
    draggable: true,
    selectable: false,
  }
}

/**
 * Reconcile React Flow's local node objects with store persons.
 * Existing node objects keep their measured dimensions and handleBounds while
 * data/position updates are applied. Returns the previous array when nothing
 * changed so React Flow skips a redundant adopt pass.
 */
function reconcileNodes(
  prev: PersonNode[],
  persons: Record<string, Person>,
): PersonNode[] {
  const next: PersonNode[] = []
  const seen = new Set<string>()
  let changed = false

  for (const node of prev) {
    const person = persons[node.id]
    if (!person) {
      changed = true
      continue
    }
    seen.add(node.id)
    const positionChanged =
      node.position.x !== person.x || node.position.y !== person.y
    const dataChanged = !sameCardData(node.data.person, person)
    if (!positionChanged && !dataChanged) {
      next.push(node)
      continue
    }
    changed = true
    next.push({
      ...node,
      position: positionChanged
        ? { x: person.x, y: person.y }
        : node.position,
      data: dataChanged ? { ...node.data, person } : node.data,
    })
  }

  for (const person of Object.values(persons)) {
    if (seen.has(person.id)) continue
    changed = true
    next.push(createPersonNode(person))
  }

  return changed ? next : prev
}

interface Props {
  onPaneDoubleClick?: (x: number, y: number) => void
  onConnectPair?: (personAId: string, personBId: string) => void
}

export default function Canvas({ onPaneDoubleClick, onConnectPair }: Props) {
  const { screenToFlowPosition } = useReactFlow()
  const hasPersons = useGraphStore((s) => Object.keys(s.persons).length > 0)
  const relationships = useGraphStore((s) => s.relationships)
  const loading = useGraphStore((s) => s.loading)
  const movePersonLocal = useGraphStore((s) => s.movePersonLocal)
  const savePersonPosition = useGraphStore((s) => s.savePersonPosition)
  const selectPerson = useGraphStore((s) => s.selectPerson)
  const selectEdge = useGraphStore((s) => s.selectEdge)
  const clearSelection = useGraphStore((s) => s.clearSelection)
  const selectedEdgeId = useGraphStore((s) => s.selectedEdgeId)
  const deleteRelationship = useGraphStore((s) => s.deleteRelationship)
  const showToast = useGraphStore((s) => s.showToast)

  const dragOriginsRef = useRef<Record<string, { x: number; y: number }>>({})
  const deletingRelRef = useRef(false)
  const [pendingDeleteRelId, setPendingDeleteRelId] = useState<string | null>(null)
  const [deletingRel, setDeletingRel] = useState(false)

  const selectedSpouseRelId =
    selectedEdgeId && selectedEdgeId.startsWith('spouse:')
      ? selectedEdgeId.slice('spouse:'.length)
      : null
  const selectedSpouseExists = selectedSpouseRelId
    ? Boolean(relationships[selectedSpouseRelId])
    : false

  const [nodes, setNodes] = useState<PersonNode[]>(() =>
    reconcileNodes([], useGraphStore.getState().persons),
  )

  // Keep local node state in sync with store persons (add/remove/data/position).
  // Position changes driven by drag already match the local node, so this is a
  // cheap no-op while dragging.
  useEffect(
    () =>
      useGraphStore.subscribe((state, prevState) => {
        if (state.persons !== prevState.persons) {
          setNodes((prev) => reconcileNodes(prev, state.persons))
        }
      }),
    [],
  )

  const onNodesChange: OnNodesChange<PersonNode> = useCallback(
    (changes) => {
      setNodes((prev) => changes.applyTo(prev))
      for (const change of changes.getByType('position')) {
        if (change.position) {
          movePersonLocal(change.id, change.position.x, change.position.y)
        }
      }
    },
    [movePersonLocal],
  )

  const edges = useMemo<Edge[]>(() => {
    const rels = Object.values(relationships)
    const list: Edge[] = []
    for (const r of rels) {
      if (r.type !== 'spouse') continue
      list.push({
        id: `spouse:${r.id}`,
        source: r.fromPersonId,
        target: r.toPersonId,
        sourceHandle: 'center-src',
        targetHandle: 'center-tgt',
        type: 'spouse',
        data: { relationshipId: r.id, isDivorced: r.isDivorced },
        selectable: true,
      })
    }
    for (const g of buildFamilyGroups(rels)) {
      list.push({
        id: `family:${g.key}`,
        source: g.parentIds[0],
        target: g.childIds[0],
        sourceHandle: 'center-src',
        targetHandle: 'center-tgt',
        type: 'family',
        data: { ...g },
        selectable: true,
      })
    }
    return list
  }, [relationships])

  const onNodeDragStart: OnNodeDrag = useCallback((_event, node) => {
    dragOriginsRef.current[node.id] = { x: node.position.x, y: node.position.y }
  }, [])

  const onNodeDragStop: OnNodeDrag = useCallback(
    (_event, node) => {
      const origin = dragOriginsRef.current[node.id]
      delete dragOriginsRef.current[node.id]
      // No drag origin means this was not a drag (e.g. a plain click); don't save.
      if (!origin) return
      // The origin may never have been persisted (e.g. an earlier save failed),
      // so always persist the final position even if it equals the origin.
      movePersonLocal(node.id, node.position.x, node.position.y)
      void savePersonPosition(node.id, origin)
    },
    [movePersonLocal, savePersonPosition],
  )

  const onNodeClick: NodeMouseHandler = useCallback(
    (_event, node) => {
      selectPerson(node.id)
    },
    [selectPerson],
  )

  const onPaneClick = useCallback(() => {
    clearSelection()
  }, [clearSelection])

  const onEdgeClick: EdgeMouseHandler = useCallback(
    (_event, edge) => {
      selectEdge(edge.id)
    },
    [selectEdge],
  )

  const handleConnect: OnConnect = useCallback(
    (connection) => {
      if (!connection.source || !connection.target) return
      if (connection.source === connection.target) return
      onConnectPair?.(connection.source, connection.target)
    },
    [onConnectPair],
  )

  const handleDeleteSpouseRel = useCallback(async () => {
    if (!pendingDeleteRelId || deletingRelRef.current) return
    const id = pendingDeleteRelId
    deletingRelRef.current = true
    setDeletingRel(true)
    try {
      await deleteRelationship(id)
      setPendingDeleteRelId(null)
    } catch (err) {
      setPendingDeleteRelId(null)
      showToast(err instanceof Error ? err.message : '删除连线失败')
    } finally {
      deletingRelRef.current = false
      setDeletingRel(false)
    }
  }, [deleteRelationship, pendingDeleteRelId, showToast])

  // Global Delete/Backspace shortcut for the selected spouse edge.
  useEffect(() => {
    if (!selectedSpouseRelId || !selectedSpouseExists) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Delete' && event.key !== 'Backspace') return
      if (event.defaultPrevented) return
      if (document.querySelector('.modal-backdrop')) return
      const target = event.target
      if (target instanceof HTMLElement) {
        if (
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          target.closest('input, textarea, select, [contenteditable="true"]')
        ) {
          return
        }
      }
      event.preventDefault()
      setPendingDeleteRelId(selectedSpouseRelId)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedSpouseRelId, selectedSpouseExists])

  const handleDoubleClick = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      if (!onPaneDoubleClick) return
      if (!(event.target instanceof Element)) return
      if (!event.target.classList.contains('react-flow__pane')) return
      const pos = screenToFlowPosition({ x: event.clientX, y: event.clientY })
      onPaneDoubleClick(pos.x, pos.y)
    },
    [onPaneDoubleClick, screenToFlowPosition],
  )

  return (
    <>
      <div className="canvas-root" onDoubleClick={handleDoubleClick}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          connectionMode={ConnectionMode.Loose}
          nodeDragThreshold={4}
          minZoom={0.1}
          maxZoom={4}
          fitView
          zoomOnDoubleClick={false}
          deleteKeyCode={null}
          proOptions={{ hideAttribution: true }}
          onNodesChange={onNodesChange}
          onNodeDragStart={onNodeDragStart}
          onNodeDragStop={onNodeDragStop}
          onNodeClick={onNodeClick}
          onPaneClick={onPaneClick}
          onEdgeClick={onEdgeClick}
          onConnect={handleConnect}
        >
          <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="#cfd6e0" />
        </ReactFlow>
        {selectedSpouseRelId && selectedSpouseExists && (
          <div className="edge-action-bar" role="toolbar" aria-label="连线操作">
            <span className="edge-action-label">已选中配偶连线</span>
            <button
              type="button"
              className="btn btn-sm danger"
              onClick={() => setPendingDeleteRelId(selectedSpouseRelId)}
            >
              删除连线
            </button>
          </div>
        )}
        {!hasPersons && !loading && <EmptyState />}
      </div>
      {pendingDeleteRelId && (
        <ConfirmDialog
          title="删除连线"
          message="确定解除该配偶关系？"
          confirmText={deletingRel ? '删除中…' : '确认'}
          danger
          disabled={deletingRel}
          onCancel={() => {
            if (!deletingRel) setPendingDeleteRelId(null)
          }}
          onConfirm={() => {
            if (!deletingRel) void handleDeleteSpouseRel()
          }}
        />
      )}
    </>
  )
}
