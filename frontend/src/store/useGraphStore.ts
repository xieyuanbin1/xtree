import { create } from 'zustand'
import { api } from '../api/client'
import type {
  Person, PersonInput, Relationship, RelationshipInput, RelationshipUpdateInput,
} from '../types'

interface GraphState {
  persons: Record<string, Person>
  relationships: Record<string, Relationship>
  selectedPersonId: string | null
  selectedEdgeId: string | null
  drawerOpen: boolean
  loading: boolean
  loadError: string | null
  toast: string | null

  loadGraph: () => Promise<void>
  showToast: (msg: string) => void
  selectPerson: (id: string | null) => void
  closeDrawer: () => void
  selectEdge: (edgeId: string | null) => void
  clearSelection: () => void
  movePersonLocal: (id: string, x: number, y: number) => void
  savePersonPosition: (id: string, prev: { x: number; y: number }) => Promise<void>
  createPerson: (input: PersonInput) => Promise<Person>
  updatePerson: (id: string, input: PersonInput) => Promise<Person>
  deletePerson: (id: string) => Promise<void>
  uploadAvatar: (file: File) => Promise<string>
  createRelationship: (input: RelationshipInput) => Promise<Relationship>
  updateRelationship: (id: string, input: RelationshipUpdateInput) => Promise<Relationship>
  deleteRelationship: (id: string) => Promise<void>
}

let toastTimer: ReturnType<typeof setTimeout> | null = null
const positionSaveSeq = new Map<string, number>()
const persistedPositions = new Map<string, { x: number; y: number }>()

function nextSaveSeq(id: string): number {
  const seq = (positionSaveSeq.get(id) ?? 0) + 1
  positionSaveSeq.set(id, seq)
  return seq
}

function toRecord<T extends { id: string }>(items: T[]): Record<string, T> {
  const out: Record<string, T> = {}
  for (const item of items) out[item.id] = item
  return out
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

export const useGraphStore = create<GraphState>()((set, get) => ({
  persons: {},
  relationships: {},
  selectedPersonId: null,
  selectedEdgeId: null,
  drawerOpen: false,
  loading: true,
  loadError: null,
  toast: null,

  loadGraph: async () => {
    set({ loading: true, loadError: null })
    try {
      const graph = await api.getGraph()
      positionSaveSeq.clear()
      persistedPositions.clear()
      for (const person of graph.persons) {
        persistedPositions.set(person.id, { x: person.x, y: person.y })
      }
      set({
        persons: toRecord(graph.persons),
        relationships: toRecord(graph.relationships),
      })
    } catch (err) {
      set({ loadError: errorMessage(err, '加载图数据失败') })
    } finally {
      set({ loading: false })
    }
  },

  showToast: (msg) => {
    if (toastTimer !== null) clearTimeout(toastTimer)
    set({ toast: msg })
    toastTimer = setTimeout(() => {
      toastTimer = null
      if (get().toast === msg) set({ toast: null })
    }, 3000)
  },

  selectPerson: (id) => {
    if (id === null) {
      set({ selectedPersonId: null, drawerOpen: false })
      return
    }
    set({ selectedPersonId: id, drawerOpen: true, selectedEdgeId: null })
  },

  closeDrawer: () => set({ drawerOpen: false, selectedPersonId: null }),

  selectEdge: (edgeId) => {
    if (edgeId === null) {
      set({ selectedEdgeId: null })
      return
    }
    set({ selectedEdgeId: edgeId, drawerOpen: false, selectedPersonId: null })
  },

  clearSelection: () => {
    set((s) => {
      if (
        s.selectedPersonId === null &&
        s.selectedEdgeId === null &&
        !s.drawerOpen
      ) {
        return s
      }
      return {
        selectedPersonId: null,
        selectedEdgeId: null,
        drawerOpen: false,
      }
    })
  },

  movePersonLocal: (id, x, y) => {
    set((s) => {
      const person = s.persons[id]
      if (!person) return s
      return { persons: { ...s.persons, [id]: { ...person, x, y } } }
    })
  },

  savePersonPosition: async (id, prev) => {
    const person = get().persons[id]
    if (!person) return
    const attempted = { x: person.x, y: person.y }
    const seq = nextSaveSeq(id)
    const isLatest = () => positionSaveSeq.get(id) === seq

    try {
      const updated = await api.updatePosition(id, attempted.x, attempted.y)
      if (!isLatest()) return
      persistedPositions.set(id, attempted)
      set((s) => {
        const current = s.persons[id]
        if (!current) return s
        if (current.x !== attempted.x || current.y !== attempted.y) {
          // A newer local position exists; don't overwrite it with this response.
          return s
        }
        return { persons: { ...s.persons, [id]: updated } }
      })
    } catch (err) {
      if (!isLatest()) return
      set((s) => {
        const current = s.persons[id]
        if (!current) return s
        if (current.x !== attempted.x || current.y !== attempted.y) return s
        const baseline = persistedPositions.get(id) ?? prev
        return { persons: { ...s.persons, [id]: { ...current, x: baseline.x, y: baseline.y } } }
      })
      get().showToast(errorMessage(err, '保存位置失败'))
    }
  },

  createPerson: async (input) => {
    const person = await api.createPerson(input)
    persistedPositions.set(person.id, { x: person.x, y: person.y })
    set((s) => ({ persons: { ...s.persons, [person.id]: person } }))
    return person
  },

  updatePerson: async (id, input) => {
    const person = await api.updatePerson(id, input)
    set((s) => ({ persons: { ...s.persons, [id]: person } }))
    return person
  },

  deletePerson: async (id) => {
    await api.deletePerson(id)
    positionSaveSeq.delete(id)
    persistedPositions.delete(id)
    set((s) => {
      const persons = { ...s.persons }
      delete persons[id]
      const relationships: Record<string, Relationship> = {}
      let removedEdge = false
      for (const [rid, r] of Object.entries(s.relationships)) {
        if (r.fromPersonId === id || r.toPersonId === id) {
          if (
            s.selectedEdgeId === rid ||
            s.selectedEdgeId === `spouse:${rid}` ||
            s.selectedEdgeId?.startsWith('family:')
          ) {
            removedEdge = true
          }
          continue
        }
        relationships[rid] = r
      }
      const selectedRemoved = s.selectedPersonId === id
      return {
        persons,
        relationships,
        selectedPersonId: selectedRemoved ? null : s.selectedPersonId,
        drawerOpen: selectedRemoved ? false : s.drawerOpen,
        selectedEdgeId: removedEdge ? null : s.selectedEdgeId,
      }
    })
  },

  uploadAvatar: async (file) => {
    const { url } = await api.uploadAvatar(file)
    return url
  },

  createRelationship: async (input) => {
    const relationship = await api.createRelationship(input)
    set((s) => ({ relationships: { ...s.relationships, [relationship.id]: relationship } }))
    return relationship
  },

  updateRelationship: async (id, input) => {
    const relationship = await api.updateRelationship(id, input)
    set((s) => ({ relationships: { ...s.relationships, [id]: relationship } }))
    return relationship
  },

  deleteRelationship: async (id) => {
    await api.deleteRelationship(id)
    set((s) => {
      const relationships = { ...s.relationships }
      delete relationships[id]
      const removedIsParentChild = s.relationships[id]?.type === 'parent_child'
      const cleared =
        s.selectedEdgeId === id ||
        s.selectedEdgeId === `spouse:${id}` ||
        (removedIsParentChild && (s.selectedEdgeId?.startsWith('family:') ?? false))
      return {
        relationships,
        selectedEdgeId: cleared ? null : s.selectedEdgeId,
      }
    })
  },
}))

export function __resetGraphStoreForTests(): void {
  if (toastTimer !== null) {
    clearTimeout(toastTimer)
    toastTimer = null
  }
  positionSaveSeq.clear()
  persistedPositions.clear()
}
