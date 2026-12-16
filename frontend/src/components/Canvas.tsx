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
import { buildFamilyGroups } from '../utils/family'
import PersonCardNode, { type PersonNode } from './PersonCardNode'
import SpouseEdge from './edges/SpouseEdge'
import FamilyEdge from './edges/FamilyEdge'
import EmptyState from './EmptyState'

const nodeTypes = { person: PersonCardNode }
const edgeTypes = { spouse: SpouseEdge, family: FamilyEdge }

export default function Canvas() {
  const persons = useGraphStore((s) => s.persons)
  const relationships = useGraphStore((s) => s.relationships)
  const selectedPersonId = useGraphStore((s) => s.selectedPersonId)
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
        zIndex: p.id === selectedPersonId ? 10 : 0,
      })),
    [persons, selectedPersonId],
  )

  const edges = useMemo<Edge[]>(() => {
    const list: Edge[] = []
    for (const r of Object.values(relationships)) {
      if (r.type === 'spouse') {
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
    }
    for (const g of buildFamilyGroups(Object.values(relationships))) {
      if (!persons[g.parentIds[0]] || !persons[g.childIds[0]]) continue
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
  }, [relationships, persons])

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
      if (origin.x === node.position.x && origin.y === node.position.y) return
      // Ensure the store has the final position before persisting it.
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
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        connectionMode={ConnectionMode.Loose}
        nodeDragThreshold={4}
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
