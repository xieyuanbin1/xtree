import { create } from 'zustand'
import { api } from '../api/client'
import type {
  Canvas, ExportDocument, ImportResult, Person, PersonEvent, PersonEventInput, PersonInput,
  PersonMedia, PersonSource, PersonSourceInput, Relationship, RelationshipInput,
  RelationshipUpdateInput,
} from '../types'
import { readSavedCanvasId, saveCanvasId } from '../utils/canvasStorage'

interface GraphState {
  canvases: Canvas[]
  currentCanvasId: string | null
  persons: Record<string, Person>
  relationships: Record<string, Relationship>
  events: Record<string, PersonEvent>
  sources: Record<string, PersonSource>
  media: Record<string, PersonMedia>
  selectedPersonId: string | null
  selectedPersonIds: string[]
  selectedEdgeId: string | null
  drawerOpen: boolean
  loading: boolean
  loadError: string | null
  toast: string | null

  init: () => Promise<void>
  switchCanvas: (id: string) => Promise<void>
  loadGraph: (canvasId?: string) => Promise<void>
  createCanvas: (name: string) => Promise<Canvas>
  renameCanvas: (id: string, name: string) => Promise<Canvas>
  deleteCanvas: (id: string) => Promise<void>
  exportCurrentCanvas: () => Promise<ExportDocument>
  exportAllCanvases: () => Promise<ExportDocument>
  exportCurrentCanvasZip: () => Promise<Blob>
  exportAllCanvasesZip: () => Promise<Blob>
  importData: (doc: unknown) => Promise<ImportResult>
  importZipData: (file: File) => Promise<ImportResult>
  showToast: (msg: string) => void
  selectPerson: (id: string | null) => void
  setSelectedPersonIds: (ids: string[]) => void
  closeDrawer: () => void
  selectEdge: (edgeId: string | null) => void
  clearSelection: () => void
  movePersonLocal: (id: string, x: number, y: number) => void
  movePersonsLocal: (moves: Array<{ id: string; x: number; y: number }>) => void
  savePersonPosition: (id: string, prev: { x: number; y: number }) => Promise<void>
  createPerson: (input: PersonInput) => Promise<Person>
  updatePerson: (id: string, input: PersonInput) => Promise<Person>
  deletePerson: (id: string) => Promise<void>
  uploadAvatar: (file: File) => Promise<string>
  createEvent: (personId: string, input: PersonEventInput) => Promise<PersonEvent>
  updateEvent: (id: string, input: PersonEventInput) => Promise<PersonEvent>
  deleteEvent: (id: string) => Promise<void>
  createSource: (personId: string, input: PersonSourceInput) => Promise<PersonSource>
  updateSource: (id: string, input: PersonSourceInput) => Promise<PersonSource>
  deleteSource: (id: string) => Promise<void>
  uploadMedia: (personId: string, file: File, title?: string) => Promise<PersonMedia>
  updateMediaTitle: (id: string, title: string) => Promise<PersonMedia>
  deleteMedia: (id: string) => Promise<void>
  createRelationship: (input: RelationshipInput) => Promise<Relationship>
  updateRelationship: (id: string, input: RelationshipUpdateInput) => Promise<Relationship>
  deleteRelationship: (id: string) => Promise<void>
}

let toastTimer: ReturnType<typeof setTimeout> | null = null
const positionSaveSeq = new Map<string, number>()
const persistedPositions = new Map<string, { x: number; y: number }>()
let nextPositionSaveSeq = 0
let graphLoadSeq = 0
let initGeneration = 0
let initListGeneration: number | null = null
let loadedCanvasId: string | null = null

function nextSaveSeq(id: string): number {
  // Monotonic across canvas switches so a stale save can never alias a newer
  // save of a same-id person after resetPositionState clears the map.
  const seq = ++nextPositionSaveSeq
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

function resetPositionState(): void {
  positionSaveSeq.clear()
  persistedPositions.clear()
}

function emptyGraphState() {
  return {
    persons: {} as Record<string, Person>,
    relationships: {} as Record<string, Relationship>,
    events: {} as Record<string, PersonEvent>,
    sources: {} as Record<string, PersonSource>,
    media: {} as Record<string, PersonMedia>,
    selectedPersonId: null,
    selectedPersonIds: [] as string[],
    selectedEdgeId: null,
    drawerOpen: false,
  }
}

function requireCanvasId(canvasId: string | null): string {
  if (!canvasId) throw new Error('未选择画布')
  return canvasId
}

export const useGraphStore = create<GraphState>()((set, get) => ({
  canvases: [],
  currentCanvasId: null,
  persons: {},
  relationships: {},
  events: {},
  sources: {},
  media: {},
  selectedPersonId: null,
  selectedPersonIds: [],
  selectedEdgeId: null,
  drawerOpen: false,
  loading: true,
  loadError: null,
  toast: null,

  init: async () => {
    const generation = ++initGeneration
    initListGeneration = generation
    set({ loading: true, loadError: null })
    try {
      const canvases = await api.getCanvases()
      if (initListGeneration === generation) initListGeneration = null
      if (generation !== initGeneration) return
      const saved = readSavedCanvasId()
      const chosen = saved && canvases.some((c) => c.id === saved)
        ? saved
        : (canvases[0]?.id ?? null)
      if (!chosen) {
        graphLoadSeq += 1
        loadedCanvasId = null
        resetPositionState()
        set({
          canvases: [],
          currentCanvasId: null,
          ...emptyGraphState(),
          loading: false,
          loadError: '未找到可用画布',
        })
        return
      }
      set({ canvases, currentCanvasId: chosen })
      saveCanvasId(chosen)
      await get().loadGraph(chosen)
    } catch (err) {
      if (initListGeneration === generation) initListGeneration = null
      if (generation !== initGeneration) return
      set({ loadError: errorMessage(err, '加载画布列表失败'), loading: false })
    }
  },

  switchCanvas: async (id) => {
    if (id === get().currentCanvasId) return
    invalidateInit()
    graphLoadSeq += 1
    resetPositionState()
    set({
      currentCanvasId: id,
      ...emptyGraphState(),
      loading: true,
      loadError: null,
    })
    saveCanvasId(id)
    await get().loadGraph(id)
  },

  loadGraph: async (canvasId) => {
    const target = canvasId ?? get().currentCanvasId
    if (!target) return
    const seq = ++graphLoadSeq
    if (loadedCanvasId !== target) {
      resetPositionState()
      set({
        ...emptyGraphState(),
        loading: true,
        loadError: null,
      })
    } else {
      set({ loading: true, loadError: null })
    }
    try {
      const graph = await api.getGraph(target)
      if (seq !== graphLoadSeq || get().currentCanvasId !== target) return
      resetPositionState()
      for (const person of graph.persons) {
        persistedPositions.set(person.id, { x: person.x, y: person.y })
      }
      loadedCanvasId = target
      set({
        persons: toRecord(graph.persons),
        relationships: toRecord(graph.relationships),
        events: toRecord(graph.events ?? []),
        sources: toRecord(graph.sources ?? []),
        media: toRecord(graph.media ?? []),
        loading: false,
        loadError: null,
      })
    } catch (err) {
      if (seq !== graphLoadSeq || get().currentCanvasId !== target) return
      set({ loadError: errorMessage(err, '加载图数据失败'), loading: false })
    }
  },

  createCanvas: async (name) => {
    const canvas = await api.createCanvas({ name })
    const canvases = await api.getCanvases()
    invalidateInit()
    set({ canvases })
    await get().switchCanvas(canvas.id)
    return canvas
  },

  renameCanvas: async (id, name) => {
    const updated = await api.renameCanvas(id, { name })
    invalidateInit()
    set((s) => ({
      canvases: s.canvases.map((c) => (c.id === id ? updated : c)),
    }))
    return updated
  },

  deleteCanvas: async (id) => {
    await api.deleteCanvas(id)
    invalidateInit()
    const state = get()
    const remaining = state.canvases.filter((c) => c.id !== id)
    if (state.currentCanvasId !== id) {
      set({ canvases: remaining })
      return
    }
    if (remaining.length === 0) {
      graphLoadSeq += 1
      loadedCanvasId = null
      resetPositionState()
      set({
        canvases: [],
        currentCanvasId: null,
        ...emptyGraphState(),
        loading: false,
        loadError: null,
      })
      return
    }
    set({ canvases: remaining })
    await get().switchCanvas(remaining[0].id)
  },

  exportCurrentCanvas: async () => {
    const canvasId = requireCanvasId(get().currentCanvasId)
    return api.exportCanvas(canvasId)
  },

  exportAllCanvases: async () => api.exportAll(),

  exportCurrentCanvasZip: async () => {
    const canvasId = requireCanvasId(get().currentCanvasId)
    return api.exportCanvasZip(canvasId)
  },

  exportAllCanvasesZip: async () => api.exportAllZip(),

  importData: async (doc) => {
    const result = await api.importData(doc)
    const canvases = await api.getCanvases()
    invalidateInit()
    set({ canvases })
    const target = result.canvases[0]?.id
    if (target && canvases.some((c) => c.id === target)) {
      if (get().currentCanvasId === target) {
        await get().loadGraph(target)
      } else {
        await get().switchCanvas(target)
      }
    }
    return result
  },

  importZipData: async (file) => {
    const result = await api.importZip(file)
    const canvases = await api.getCanvases()
    invalidateInit()
    set({ canvases })
    const target = result.canvases[0]?.id
    if (target && canvases.some((c) => c.id === target)) {
      if (get().currentCanvasId === target) {
        await get().loadGraph(target)
      } else {
        await get().switchCanvas(target)
      }
    }
    return result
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
      set({ selectedPersonId: null, selectedPersonIds: [], drawerOpen: false })
      return
    }
    set({
      selectedPersonId: id,
      selectedPersonIds: [id],
      drawerOpen: true,
      selectedEdgeId: null,
    })
  },

  setSelectedPersonIds: (ids) => {
    set((s) => {
      const normalized: string[] = []
      const seen = new Set<string>()
      for (const id of ids) {
        if (seen.has(id) || !s.persons[id]) continue
        seen.add(id)
        normalized.push(id)
      }
      const same =
        normalized.length === s.selectedPersonIds.length &&
        normalized.every((id) => s.selectedPersonIds.includes(id))
      if (same) return s
      const keepFocus =
        normalized.length === 1 &&
        s.drawerOpen &&
        s.selectedPersonId === normalized[0]
      return {
        selectedPersonIds: normalized,
        selectedPersonId: keepFocus ? s.selectedPersonId : null,
        drawerOpen: keepFocus,
        selectedEdgeId: normalized.length > 0 ? null : s.selectedEdgeId,
      }
    })
  },

  closeDrawer: () =>
    set({ drawerOpen: false, selectedPersonId: null, selectedPersonIds: [] }),

  selectEdge: (edgeId) => {
    if (edgeId === null) {
      set({ selectedEdgeId: null })
      return
    }
    set({
      selectedEdgeId: edgeId,
      drawerOpen: false,
      selectedPersonId: null,
      selectedPersonIds: [],
    })
  },

  clearSelection: () => {
    set((s) => {
      if (
        s.selectedPersonId === null &&
        s.selectedPersonIds.length === 0 &&
        s.selectedEdgeId === null &&
        !s.drawerOpen
      ) {
        return s
      }
      return {
        selectedPersonId: null,
        selectedPersonIds: [],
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

  movePersonsLocal: (moves) => {
    if (moves.length === 0) return
    set((s) => {
      let changed = false
      const persons = { ...s.persons }
      for (const move of moves) {
        const person = persons[move.id]
        if (!person) continue
        if (person.x === move.x && person.y === move.y) continue
        persons[move.id] = { ...person, x: move.x, y: move.y }
        changed = true
      }
      return changed ? { persons } : s
    })
  },

  savePersonPosition: async (id, prev) => {
    const canvasId = requireCanvasId(get().currentCanvasId)
    const person = get().persons[id]
    if (!person) return
    const attempted = { x: person.x, y: person.y }
    const seq = nextSaveSeq(id)
    const isLatest = () =>
      positionSaveSeq.get(id) === seq && get().currentCanvasId === canvasId

    try {
      const updated = await api.updatePosition(canvasId, id, attempted.x, attempted.y)
      if (!isLatest()) return
      persistedPositions.set(id, attempted)
      set((s) => {
        if (s.currentCanvasId !== canvasId) return s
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
        if (s.currentCanvasId !== canvasId) return s
        const current = s.persons[id]
        if (!current) return s
        if (current.x !== attempted.x || current.y !== attempted.y) return s
        const baseline = persistedPositions.get(id) ?? prev
        return { persons: { ...s.persons, [id]: { ...current, x: baseline.x, y: baseline.y } } }
      })
      if (get().currentCanvasId === canvasId) {
        get().showToast(errorMessage(err, '保存位置失败'))
      }
    }
  },

  createPerson: async (input) => {
    const canvasId = requireCanvasId(get().currentCanvasId)
    const person = await api.createPerson(canvasId, input)
    if (get().currentCanvasId === canvasId) {
      persistedPositions.set(person.id, { x: person.x, y: person.y })
      set((s) => {
        if (s.currentCanvasId !== canvasId) return s
        return { persons: { ...s.persons, [person.id]: person } }
      })
    }
    return person
  },

  updatePerson: async (id, input) => {
    const canvasId = requireCanvasId(get().currentCanvasId)
    const person = await api.updatePerson(canvasId, id, input)
    if (get().currentCanvasId === canvasId) {
      set((s) => {
        if (s.currentCanvasId !== canvasId) return s
        return { persons: { ...s.persons, [id]: person } }
      })
    }
    return person
  },

  deletePerson: async (id) => {
    const canvasId = requireCanvasId(get().currentCanvasId)
    await api.deletePerson(canvasId, id)
    if (get().currentCanvasId !== canvasId) return
    positionSaveSeq.delete(id)
    persistedPositions.delete(id)
    set((s) => {
      if (s.currentCanvasId !== canvasId) return s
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
      const events = { ...s.events }
      const sources = { ...s.sources }
      const media = { ...s.media }
      for (const [eid, event] of Object.entries(events)) {
        if (event.personId === id) delete events[eid]
      }
      for (const [sid, source] of Object.entries(sources)) {
        if (source.personId === id) delete sources[sid]
      }
      for (const [mid, item] of Object.entries(media)) {
        if (item.personId === id) delete media[mid]
      }
      const selectedRemoved = s.selectedPersonId === id
      const selectedPersonIds = s.selectedPersonIds.includes(id)
        ? s.selectedPersonIds.filter((pid) => pid !== id)
        : s.selectedPersonIds
      return {
        persons,
        relationships,
        events,
        sources,
        media,
        selectedPersonId: selectedRemoved ? null : s.selectedPersonId,
        selectedPersonIds,
        drawerOpen: selectedRemoved ? false : s.drawerOpen,
        selectedEdgeId: removedEdge ? null : s.selectedEdgeId,
      }
    })
  },

  uploadAvatar: async (file) => {
    const { url } = await api.uploadAvatar(file)
    return url
  },

  createEvent: async (personId, input) => {
    const canvasId = requireCanvasId(get().currentCanvasId)
    const event = await api.createEvent(canvasId, personId, input)
    if (get().currentCanvasId === canvasId) {
      set((s) => {
        if (s.currentCanvasId !== canvasId) return s
        return { events: { ...s.events, [event.id]: event } }
      })
    }
    return event
  },

  updateEvent: async (id, input) => {
    const canvasId = requireCanvasId(get().currentCanvasId)
    const event = await api.updateEvent(canvasId, id, input)
    if (get().currentCanvasId === canvasId) {
      set((s) => {
        if (s.currentCanvasId !== canvasId) return s
        return { events: { ...s.events, [id]: event } }
      })
    }
    return event
  },

  deleteEvent: async (id) => {
    const canvasId = requireCanvasId(get().currentCanvasId)
    await api.deleteEvent(canvasId, id)
    if (get().currentCanvasId !== canvasId) return
    set((s) => {
      if (s.currentCanvasId !== canvasId) return s
      const events = { ...s.events }
      delete events[id]
      return { events }
    })
  },

  createSource: async (personId, input) => {
    const canvasId = requireCanvasId(get().currentCanvasId)
    const source = await api.createSource(canvasId, personId, input)
    if (get().currentCanvasId === canvasId) {
      set((s) => {
        if (s.currentCanvasId !== canvasId) return s
        return { sources: { ...s.sources, [source.id]: source } }
      })
    }
    return source
  },

  updateSource: async (id, input) => {
    const canvasId = requireCanvasId(get().currentCanvasId)
    const source = await api.updateSource(canvasId, id, input)
    if (get().currentCanvasId === canvasId) {
      set((s) => {
        if (s.currentCanvasId !== canvasId) return s
        return { sources: { ...s.sources, [id]: source } }
      })
    }
    return source
  },

  deleteSource: async (id) => {
    const canvasId = requireCanvasId(get().currentCanvasId)
    await api.deleteSource(canvasId, id)
    if (get().currentCanvasId !== canvasId) return
    set((s) => {
      if (s.currentCanvasId !== canvasId) return s
      const sources = { ...s.sources }
      delete sources[id]
      return { sources }
    })
  },

  uploadMedia: async (personId, file, title = '') => {
    const canvasId = requireCanvasId(get().currentCanvasId)
    const media = await api.uploadMedia(canvasId, personId, file, title)
    if (get().currentCanvasId === canvasId) {
      set((s) => {
        if (s.currentCanvasId !== canvasId) return s
        return { media: { ...s.media, [media.id]: media } }
      })
    }
    return media
  },

  updateMediaTitle: async (id, title) => {
    const canvasId = requireCanvasId(get().currentCanvasId)
    const media = await api.updateMedia(canvasId, id, title)
    if (get().currentCanvasId === canvasId) {
      set((s) => {
        if (s.currentCanvasId !== canvasId) return s
        return { media: { ...s.media, [id]: media } }
      })
    }
    return media
  },

  deleteMedia: async (id) => {
    const canvasId = requireCanvasId(get().currentCanvasId)
    await api.deleteMedia(canvasId, id)
    if (get().currentCanvasId !== canvasId) return
    set((s) => {
      if (s.currentCanvasId !== canvasId) return s
      const media = { ...s.media }
      delete media[id]
      return { media }
    })
  },

  createRelationship: async (input) => {
    const canvasId = requireCanvasId(get().currentCanvasId)
    const relationship = await api.createRelationship(canvasId, input)
    if (get().currentCanvasId === canvasId) {
      set((s) => {
        if (s.currentCanvasId !== canvasId) return s
        return { relationships: { ...s.relationships, [relationship.id]: relationship } }
      })
    }
    return relationship
  },

  updateRelationship: async (id, input) => {
    const canvasId = requireCanvasId(get().currentCanvasId)
    const relationship = await api.updateRelationship(canvasId, id, input)
    if (get().currentCanvasId === canvasId) {
      set((s) => {
        if (s.currentCanvasId !== canvasId) return s
        return { relationships: { ...s.relationships, [id]: relationship } }
      })
    }
    return relationship
  },

  deleteRelationship: async (id) => {
    const canvasId = requireCanvasId(get().currentCanvasId)
    await api.deleteRelationship(canvasId, id)
    if (get().currentCanvasId !== canvasId) return
    set((s) => {
      if (s.currentCanvasId !== canvasId) return s
      const removedIsParentChild = s.relationships[id]?.type === 'parent_child'
      const relationships = { ...s.relationships }
      delete relationships[id]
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

// Invalidate any in-flight init so its stale result cannot overwrite newer
// canvas mutation state. If init is still awaiting the canvas list, release
// the loading state it owned since it will no longer update state.
function invalidateInit(): void {
  initGeneration += 1
  if (initListGeneration !== null) {
    initListGeneration = null
    useGraphStore.setState({ loading: false })
  }
}

export function __resetGraphStoreForTests(): void {
  if (toastTimer !== null) {
    clearTimeout(toastTimer)
    toastTimer = null
  }
  positionSaveSeq.clear()
  persistedPositions.clear()
  nextPositionSaveSeq = 0
  graphLoadSeq = 0
  initGeneration = 0
  initListGeneration = null
  loadedCanvasId = null
}
