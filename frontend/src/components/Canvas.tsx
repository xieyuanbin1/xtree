import { useCallback, useMemo, useRef } from 'react'
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  ReactFlow,
  type Edge,
  type EdgeMouseHandler,
  type NodeChangeset,
  type NodeMouseHandler,
  type OnNodeDrag,
} from '@xyflow/react'
import { useGraphStore } from '../store/useGraphStore'
import PersonCardNode, { type PersonNode } from './PersonCardNode'
import EmptyState from './EmptyState'

const nodeTypes = { person: PersonCardNode }
const EMPTY_EDGES: Edge[] = []

export default function Canvas() {
  const persons = useGraphStore((s) => s.persons)
  const loading = useGraphStore((s) => s.loading)
  const movePersonLocal = useGraphStore((s) => s.movePersonLocal)
  const savePersonPosition = useGraphStore((s) => s.savePersonPosition)
  const selectPerson = useGraphStore((s) => s.selectPerson)
  const selectEdge = useGraphStore((s) => s.selectEdge)

  const dragOriginsRef = useRef<Record<string, { x: number; y: number }>>({})

  const nodes = useMemo<PersonNode[]>(
    () =>
      Object.values(persons).map((p) => ({
        id: p.id,
        type: 'person',
        position: { x: p.x, y: p.y },
        data: { person: p },
        draggable: true,
        selectable: false,
      })),
    [persons],
  )

  const onNodesChange = useCallback(
    (changes: NodeChangeset) => {
      for (const change of changes) {
        if (change.type === 'position' && change.position) {
          movePersonLocal(change.id, change.position.x, change.position.y)
        }
      }
    },
    [movePersonLocal],
  )

  const onNodeDragStart: OnNodeDrag = useCallback((_event, node) => {
    dragOriginsRef.current[node.id] = { x: node.position.x, y: node.position.y }
  }, [])

  const onNodeDragStop: OnNodeDrag = useCallback(
    (_event, node) => {
      const origin = dragOriginsRef.current[node.id] ?? {
        x: node.position.x,
        y: node.position.y,
      }
      delete dragOriginsRef.current[node.id]
      void savePersonPosition(node.id, origin)
    },
    [savePersonPosition],
  )

  const onNodeClick: NodeMouseHandler = useCallback(
    (_event, node) => {
      selectPerson(node.id)
    },
    [selectPerson],
  )

  const onPaneClick = useCallback(() => {
    selectPerson(null)
    selectEdge(null)
  }, [selectPerson, selectEdge])

  const onEdgeClick: EdgeMouseHandler = useCallback(
    (_event, edge) => {
      selectEdge(edge.id)
    },
    [selectEdge],
  )

  return (
    <>
      <ReactFlow
        nodes={nodes}
        edges={EMPTY_EDGES}
        nodeTypes={nodeTypes}
        connectionMode={ConnectionMode.Loose}
        minZoom={0.1}
        maxZoom={4}
        fitView
        proOptions={{ hideAttribution: true }}
        onNodesChange={onNodesChange}
        onNodeDragStart={onNodeDragStart}
        onNodeDragStop={onNodeDragStop}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        onEdgeClick={onEdgeClick}
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="#cfd6e0" />
      </ReactFlow>
      {Object.keys(persons).length === 0 && !loading && <EmptyState />}
    </>
  )
}
