import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import type {
  Canvas, Graph, Person, PersonEvent, PersonEventInput, PersonInput,
  PersonMedia, PersonSource, PersonSourceInput, Relationship, RelationshipInput,
} from '../types'
import { __resetGraphStoreForTests, useGraphStore } from './useGraphStore'

vi.mock('../api/client', () => ({
  api: {
    getCanvases: vi.fn(),
    createCanvas: vi.fn(),
    renameCanvas: vi.fn(),
    deleteCanvas: vi.fn(),
    exportCanvas: vi.fn(),
    exportAll: vi.fn(),
    exportCanvasZip: vi.fn(),
    exportAllZip: vi.fn(),
    importData: vi.fn(),
    importZip: vi.fn(),
    getGraph: vi.fn(),
    updatePosition: vi.fn(),
    createPerson: vi.fn(),
    updatePerson: vi.fn(),
    deletePerson: vi.fn(),
    uploadAvatar: vi.fn(),
    createRelationship: vi.fn(),
    updateRelationship: vi.fn(),
    deleteRelationship: vi.fn(),
    createEvent: vi.fn(),
    updateEvent: vi.fn(),
    deleteEvent: vi.fn(),
    createSource: vi.fn(),
    updateSource: vi.fn(),
    deleteSource: vi.fn(),
    uploadMedia: vi.fn(),
    updateMedia: vi.fn(),
    deleteMedia: vi.fn(),
  },
}))

function makeCanvas(overrides: Partial<Canvas> = {}): Canvas {
  return {
    id: 'c1',
    name: '我的画布',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

function makePerson(overrides: Partial<Person> = {}): Person {
  return {
    id: 'p1',
    canvasId: 'c1',
    name: '测试',
    avatarUrl: null,
    gender: 'unknown',
    genealogyName: null,
    courtesyName: null,
    aliases: null,
    birthDate: null,
    birthCalendar: 'solar',
    birthLeapMonth: false,
    birthDateApprox: false,
    birthTime: null,
    deathDate: null,
    deathCalendar: 'solar',
    deathLeapMonth: false,
    deathDateApprox: false,
    deathTime: null,
    isDeceased: false,
    address: null,
    addressLat: null,
    addressLng: null,
    nativePlace: null,
    birthPlace: null,
    deathPlace: null,
    burialPlace: null,
    rankInFamily: null,
    generationName: null,
    branch: null,
    generationNumber: null,
    occupation: null,
    education: null,
    title: null,
    achievements: null,
    bio: null,
    notes: null,
    phone: null,
    wechat: null,
    email: null,
    tags: [],
    x: 0,
    y: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

function makeRelationship(overrides: Partial<Relationship> = {}): Relationship {
  return {
    id: 'r1',
    canvasId: 'c1',
    type: 'spouse',
    fromPersonId: 'p1',
    toPersonId: 'p2',
    isDivorced: false,
    marriageDate: null,
    divorceDate: null,
    parentType: null,
    parentRole: null,
    childOrder: null,
    spouseOrder: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

const personInput: PersonInput = {
  name: '新人物',
  avatarUrl: '',
  gender: 'unknown',
  genealogyName: '',
  courtesyName: '',
  aliases: '',
  birthDate: '',
  birthCalendar: 'solar',
  birthLeapMonth: false,
  birthDateApprox: false,
  birthTime: '',
  deathDate: '',
  deathCalendar: 'solar',
  deathLeapMonth: false,
  deathDateApprox: false,
  deathTime: '',
  isDeceased: false,
  address: '',
  addressLat: null,
  addressLng: null,
  nativePlace: '',
  birthPlace: '',
  deathPlace: '',
  burialPlace: '',
  rankInFamily: '',
  generationName: '',
  branch: '',
  generationNumber: null,
  occupation: '',
  education: '',
  title: '',
  achievements: '',
  bio: '',
  notes: '',
  phone: '',
  wechat: '',
  email: '',
  tags: [],
  x: 0,
  y: 0,
}

const relationshipInput: RelationshipInput = {
  type: 'spouse',
  fromPersonId: 'p1',
  toPersonId: 'p2',
  isDivorced: false,
  marriageDate: '',
  divorceDate: '',
  parentType: '',
  parentRole: '',
  childOrder: null,
  spouseOrder: null,
}

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason: unknown) => void
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function createMemoryStorage(): Storage {
  const data = new Map<string, string>()
  return {
    get length() {
      return data.size
    },
    clear: () => {
      data.clear()
    },
    getItem: (key) => data.get(key) ?? null,
    key: (index) => Array.from(data.keys())[index] ?? null,
    removeItem: (key) => {
      data.delete(key)
    },
    setItem: (key, value) => {
      data.set(key, String(value))
    },
  }
}

const canvasA = makeCanvas({ id: 'c1', name: '画布一' })
const canvasB = makeCanvas({ id: 'c2', name: '画布二' })
const canvasC = makeCanvas({ id: 'c3', name: '画布三' })

let storage: Storage

beforeEach(() => {
  __resetGraphStoreForTests()
  vi.resetAllMocks()
  storage = createMemoryStorage()
  vi.stubGlobal('localStorage', storage)
  useGraphStore.setState({
    canvases: [canvasA],
    currentCanvasId: canvasA.id,
    persons: {},
    relationships: {},
    events: {},
    sources: {},
    media: {},
    selectedPersonId: null,
    selectedPersonIds: [],
    selectedEdgeId: null,
    drawerOpen: false,
    loading: false,
    loadError: null,
    toast: null,
  })
})

afterEach(() => {
  __resetGraphStoreForTests()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

async function seedPerson(person: Person): Promise<void> {
  vi.mocked(api.getGraph).mockResolvedValueOnce({ persons: [person], relationships: [] })
  await useGraphStore.getState().loadGraph()
}

async function switchToB(graph: Graph = { persons: [], relationships: [] }): Promise<void> {
  vi.mocked(api.getGraph).mockResolvedValueOnce(graph)
  await useGraphStore.getState().switchCanvas(canvasB.id)
}

function positionOf(id = 'p1'): { x: number; y: number } {
  const person = useGraphStore.getState().persons[id]
  return { x: person.x, y: person.y }
}

describe('init', () => {
  it('selects the first canvas and loads its graph when localStorage is unavailable', async () => {
    vi.stubGlobal('localStorage', undefined)
    vi.mocked(api.getCanvases).mockResolvedValueOnce([canvasA, canvasB])
    vi.mocked(api.getGraph).mockResolvedValueOnce({ persons: [makePerson()], relationships: [] })

    await useGraphStore.getState().init()

    const state = useGraphStore.getState()
    expect(state.canvases).toEqual([canvasA, canvasB])
    expect(state.currentCanvasId).toBe('c1')
    expect(state.persons.p1).toBeDefined()
    expect(state.loading).toBe(false)
    expect(state.loadError).toBeNull()
    expect(api.getGraph).toHaveBeenCalledWith('c1')
  })

  it('uses a valid saved canvas id from localStorage', async () => {
    storage.setItem('xtree.currentCanvasId', 'c2')
    vi.mocked(api.getCanvases).mockResolvedValueOnce([canvasA, canvasB])
    vi.mocked(api.getGraph).mockResolvedValueOnce({
      persons: [makePerson({ id: 'p2', canvasId: 'c2' })],
      relationships: [],
    })

    await useGraphStore.getState().init()

    const state = useGraphStore.getState()
    expect(state.currentCanvasId).toBe('c2')
    expect(state.persons.p2).toBeDefined()
    expect(api.getGraph).toHaveBeenCalledWith('c2')
  })

  it('falls back to the first canvas when the saved id is stale', async () => {
    storage.setItem('xtree.currentCanvasId', 'deleted-canvas')
    vi.mocked(api.getCanvases).mockResolvedValueOnce([canvasA, canvasB])
    vi.mocked(api.getGraph).mockResolvedValueOnce({ persons: [], relationships: [] })

    await useGraphStore.getState().init()

    const state = useGraphStore.getState()
    expect(state.currentCanvasId).toBe('c1')
    expect(api.getGraph).toHaveBeenCalledWith('c1')
    expect(storage.getItem('xtree.currentCanvasId')).toBe('c1')
  })

  it('treats an empty canvas list as a load failure', async () => {
    vi.mocked(api.getCanvases).mockResolvedValueOnce([])

    await useGraphStore.getState().init()

    const state = useGraphStore.getState()
    expect(state.canvases).toEqual([])
    expect(state.currentCanvasId).toBeNull()
    expect(state.loading).toBe(false)
    expect(state.loadError).not.toBeNull()
    expect(api.getGraph).not.toHaveBeenCalled()
  })

  it('clears loadError when init retries successfully after a failure', async () => {
    vi.mocked(api.getCanvases).mockRejectedValueOnce(new Error('网络错误'))
    await useGraphStore.getState().init()
    expect(useGraphStore.getState().loadError).toBe('网络错误')
    expect(useGraphStore.getState().loading).toBe(false)

    vi.mocked(api.getCanvases).mockResolvedValueOnce([canvasA])
    vi.mocked(api.getGraph).mockResolvedValueOnce({ persons: [makePerson()], relationships: [] })
    await useGraphStore.getState().init()

    const state = useGraphStore.getState()
    expect(state.loadError).toBeNull()
    expect(state.loading).toBe(false)
    expect(state.currentCanvasId).toBe('c1')
    expect(state.persons.p1).toBeDefined()
  })

  it('ignores a stale getCanvases success after a newer init succeeds', async () => {
    const firstFetch = deferred<Canvas[]>()
    vi.mocked(api.getCanvases)
      .mockReturnValueOnce(firstFetch.promise)
      .mockResolvedValueOnce([canvasB])
    vi.mocked(api.getGraph).mockResolvedValueOnce({
      persons: [makePerson({ id: 'p2', canvasId: 'c2' })],
      relationships: [],
    })

    const firstInit = useGraphStore.getState().init()
    const secondInit = useGraphStore.getState().init()
    await secondInit

    let state = useGraphStore.getState()
    expect(state.currentCanvasId).toBe('c2')
    expect(state.canvases).toEqual([canvasB])
    expect(state.persons.p2).toBeDefined()

    firstFetch.resolve([canvasA])
    await firstInit

    state = useGraphStore.getState()
    expect(state.currentCanvasId).toBe('c2')
    expect(state.canvases).toEqual([canvasB])
    expect(state.persons.p2).toBeDefined()
    expect(state.persons.p1).toBeUndefined()
    expect(state.loadError).toBeNull()
    expect(state.loading).toBe(false)
    expect(api.getGraph).toHaveBeenCalledTimes(1)
    expect(api.getGraph).toHaveBeenCalledWith('c2')
  })

  it('ignores a stale init failure after a newer init succeeds', async () => {
    const firstFetch = deferred<Canvas[]>()
    vi.mocked(api.getCanvases)
      .mockReturnValueOnce(firstFetch.promise)
      .mockResolvedValueOnce([canvasB])
    vi.mocked(api.getGraph).mockResolvedValueOnce({
      persons: [makePerson({ id: 'p2', canvasId: 'c2' })],
      relationships: [],
    })

    const firstInit = useGraphStore.getState().init()
    const secondInit = useGraphStore.getState().init()
    await secondInit

    firstFetch.reject(new Error('旧初始化失败'))
    await firstInit

    const state = useGraphStore.getState()
    expect(state.currentCanvasId).toBe('c2')
    expect(state.canvases).toEqual([canvasB])
    expect(state.persons.p2).toBeDefined()
    expect(state.loadError).toBeNull()
    expect(state.loading).toBe(false)
  })

  it('ignores an in-flight init after switchCanvas resolves first', async () => {
    useGraphStore.setState({ canvases: [canvasA, canvasB], currentCanvasId: 'c1' })
    const initFetch = deferred<Canvas[]>()
    vi.mocked(api.getCanvases).mockReturnValueOnce(initFetch.promise)
    vi.mocked(api.getGraph).mockResolvedValueOnce({
      persons: [makePerson({ id: 'p2', canvasId: 'c2' })],
      relationships: [],
    })

    const initPromise = useGraphStore.getState().init()
    await useGraphStore.getState().switchCanvas('c2')

    initFetch.resolve([canvasA])
    await initPromise

    const state = useGraphStore.getState()
    expect(state.currentCanvasId).toBe('c2')
    expect(state.canvases).toEqual([canvasA, canvasB])
    expect(state.persons.p2).toBeDefined()
    expect(state.persons.p1).toBeUndefined()
    expect(state.loading).toBe(false)
    expect(api.getGraph).toHaveBeenCalledTimes(1)
    expect(api.getGraph).toHaveBeenCalledWith('c2')
    expect(storage.getItem('xtree.currentCanvasId')).toBe('c2')
  })

  it('ignores an in-flight init after createCanvas resolves first', async () => {
    useGraphStore.setState({ canvases: [canvasA, canvasB], currentCanvasId: 'c1' })
    const initFetch = deferred<Canvas[]>()
    vi.mocked(api.getCanvases)
      .mockReturnValueOnce(initFetch.promise)
      .mockResolvedValueOnce([canvasA, canvasB, canvasC])
    vi.mocked(api.createCanvas).mockResolvedValueOnce(canvasC)
    vi.mocked(api.getGraph).mockResolvedValueOnce({
      persons: [makePerson({ id: 'p3', canvasId: 'c3' })],
      relationships: [],
    })

    const initPromise = useGraphStore.getState().init()
    const created = await useGraphStore.getState().createCanvas('画布三')
    expect(created).toEqual(canvasC)

    initFetch.resolve([canvasA, canvasB])
    await initPromise

    const state = useGraphStore.getState()
    expect(state.currentCanvasId).toBe('c3')
    expect(state.canvases).toEqual([canvasA, canvasB, canvasC])
    expect(state.persons.p3).toBeDefined()
    expect(state.persons.p1).toBeUndefined()
    expect(state.loading).toBe(false)
    expect(api.getGraph).toHaveBeenCalledTimes(1)
    expect(api.getGraph).toHaveBeenCalledWith('c3')
    expect(storage.getItem('xtree.currentCanvasId')).toBe('c3')
  })
})

describe('switchCanvas', () => {
  it('clears old graph/selection/drawer, persists the id and loads the target canvas', async () => {
    await seedPerson(makePerson())
    useGraphStore.setState({
      canvases: [canvasA, canvasB],
      selectedPersonId: 'p1',
      selectedPersonIds: ['p1'],
      selectedEdgeId: 'r1',
      drawerOpen: true,
    })
    const pending = deferred<Graph>()
    vi.mocked(api.getGraph).mockReturnValueOnce(pending.promise)

    const switching = useGraphStore.getState().switchCanvas('c2')

    let state = useGraphStore.getState()
    expect(state.currentCanvasId).toBe('c2')
    expect(state.persons).toEqual({})
    expect(state.relationships).toEqual({})
    expect(state.selectedPersonId).toBeNull()
    expect(state.selectedPersonIds).toEqual([])
    expect(state.selectedEdgeId).toBeNull()
    expect(state.drawerOpen).toBe(false)
    expect(state.loading).toBe(true)
    expect(storage.getItem('xtree.currentCanvasId')).toBe('c2')
    expect(api.getGraph).toHaveBeenCalledWith('c2')

    pending.resolve({
      persons: [makePerson({ id: 'p2', canvasId: 'c2' })],
      relationships: [],
    })
    await switching

    state = useGraphStore.getState()
    expect(state.persons.p2).toBeDefined()
    expect(state.persons.p1).toBeUndefined()
    expect(state.loading).toBe(false)
    expect(state.loadError).toBeNull()
  })

  it('ignores switching to the current canvas', async () => {
    await seedPerson(makePerson())
    vi.mocked(api.getGraph).mockClear()

    await useGraphStore.getState().switchCanvas('c1')

    expect(api.getGraph).not.toHaveBeenCalled()
  })

  it('ignores a stale load response after rapid switching', async () => {
    useGraphStore.setState({ canvases: [canvasA, canvasB, canvasC] })
    const loadA = deferred<Graph>()
    const loadB = deferred<Graph>()
    vi.mocked(api.getGraph)
      .mockReturnValueOnce(loadA.promise)
      .mockReturnValueOnce(loadB.promise)

    const switchA = useGraphStore.getState().switchCanvas('c2')
    const switchB = useGraphStore.getState().switchCanvas('c3')

    loadB.resolve({
      persons: [makePerson({ id: 'p3', canvasId: 'c3' })],
      relationships: [],
    })
    await switchB
    expect(useGraphStore.getState().persons.p3).toBeDefined()
    expect(useGraphStore.getState().currentCanvasId).toBe('c3')

    loadA.resolve({
      persons: [makePerson({ id: 'p2', canvasId: 'c2' })],
      relationships: [],
    })
    await switchA

    const state = useGraphStore.getState()
    expect(state.currentCanvasId).toBe('c3')
    expect(state.persons.p3).toBeDefined()
    expect(state.persons.p2).toBeUndefined()
    expect(state.loading).toBe(false)
    expect(state.loadError).toBeNull()
    expect(storage.getItem('xtree.currentCanvasId')).toBe('c3')
  })

  it('ignores a stale load failure after switching away', async () => {
    useGraphStore.setState({ canvases: [canvasA, canvasB, canvasC] })
    const loadA = deferred<Graph>()
    vi.mocked(api.getGraph)
      .mockReturnValueOnce(loadA.promise)
      .mockResolvedValueOnce({
        persons: [makePerson({ id: 'p3', canvasId: 'c3' })],
        relationships: [],
      })

    const switchA = useGraphStore.getState().switchCanvas('c2')
    await useGraphStore.getState().switchCanvas('c3')

    loadA.reject(new Error('旧画布加载失败'))
    await switchA

    const state = useGraphStore.getState()
    expect(state.currentCanvasId).toBe('c3')
    expect(state.persons.p3).toBeDefined()
    expect(state.loadError).toBeNull()
    expect(state.loading).toBe(false)
  })

  it('keeps the selected canvas id and error on load failure, then retries', async () => {
    vi.mocked(api.getGraph).mockRejectedValueOnce(new Error('加载失败'))

    await useGraphStore.getState().switchCanvas('c2')
    let state = useGraphStore.getState()
    expect(state.currentCanvasId).toBe('c2')
    expect(state.loadError).toBe('加载失败')
    expect(state.loading).toBe(false)
    expect(storage.getItem('xtree.currentCanvasId')).toBe('c2')

    vi.mocked(api.getGraph).mockResolvedValueOnce({
      persons: [makePerson({ id: 'p2', canvasId: 'c2' })],
      relationships: [],
    })
    await useGraphStore.getState().loadGraph()

    state = useGraphStore.getState()
    expect(state.loadError).toBeNull()
    expect(state.loading).toBe(false)
    expect(state.persons.p2).toBeDefined()
  })
})

describe('stale canvas write guards', () => {
  it('does not let a stale createPerson pollute the new canvas', async () => {
    await seedPerson(makePerson())
    const pending = deferred<Person>()
    vi.mocked(api.createPerson).mockReturnValueOnce(pending.promise)

    const creating = useGraphStore.getState().createPerson(personInput)
    await switchToB({ persons: [makePerson({ id: 'p2', canvasId: 'c2' })], relationships: [] })

    const created = makePerson({ id: 'old-person', canvasId: 'c1' })
    pending.resolve(created)
    await expect(creating).resolves.toBe(created)

    const state = useGraphStore.getState()
    expect(api.createPerson).toHaveBeenCalledWith('c1', personInput)
    expect(state.persons['old-person']).toBeUndefined()
    expect(Object.keys(state.persons)).toEqual(['p2'])
  })

  it('does not let a stale updatePerson overwrite the new canvas', async () => {
    await seedPerson(makePerson({ name: '旧名字' }))
    const pending = deferred<Person>()
    vi.mocked(api.updatePerson).mockReturnValueOnce(pending.promise)

    const updating = useGraphStore.getState().updatePerson('p1', personInput)
    await switchToB({
      persons: [makePerson({ id: 'p1', canvasId: 'c2', name: '新画布人物' })],
      relationships: [],
    })

    const updated = makePerson({ id: 'p1', canvasId: 'c1', name: '旧画布更新' })
    pending.resolve(updated)
    await expect(updating).resolves.toBe(updated)

    const state = useGraphStore.getState()
    expect(api.updatePerson).toHaveBeenCalledWith('c1', 'p1', personInput)
    expect(state.persons.p1.name).toBe('新画布人物')
  })

  it('does not let a stale deletePerson remove new canvas state or selection', async () => {
    await seedPerson(makePerson())
    const pending = deferred<{ id: string }>()
    vi.mocked(api.deletePerson).mockReturnValueOnce(pending.promise)

    const deleting = useGraphStore.getState().deletePerson('p1')
    await switchToB({ persons: [makePerson({ id: 'p1', canvasId: 'c2' })], relationships: [] })
    useGraphStore.setState({ selectedPersonId: 'p1', drawerOpen: true })

    pending.resolve({ id: 'p1' })
    await deleting

    const state = useGraphStore.getState()
    expect(api.deletePerson).toHaveBeenCalledWith('c1', 'p1')
    expect(state.persons.p1).toBeDefined()
    expect(state.selectedPersonId).toBe('p1')
    expect(state.drawerOpen).toBe(true)
  })

  it('does not let a stale createRelationship pollute the new canvas', async () => {
    await seedPerson(makePerson())
    const pending = deferred<Relationship>()
    vi.mocked(api.createRelationship).mockReturnValueOnce(pending.promise)

    const creating = useGraphStore.getState().createRelationship(relationshipInput)
    await switchToB({
      persons: [makePerson({ id: 'p2', canvasId: 'c2' })],
      relationships: [makeRelationship({ id: 'r1', canvasId: 'c2', fromPersonId: 'p2', toPersonId: 'p1' })],
    })

    const created = makeRelationship({ id: 'r1', canvasId: 'c1' })
    pending.resolve(created)
    await expect(creating).resolves.toBe(created)

    const state = useGraphStore.getState()
    expect(api.createRelationship).toHaveBeenCalledWith('c1', relationshipInput)
    expect(state.relationships.r1.canvasId).toBe('c2')
  })

  it('does not let a stale position save success overwrite the new canvas', async () => {
    await seedPerson(makePerson({ x: 0, y: 0 }))
    useGraphStore.getState().movePersonLocal('p1', 10, 20)
    const pending = deferred<Person>()
    vi.mocked(api.updatePosition).mockReturnValueOnce(pending.promise)

    const saving = useGraphStore.getState().savePersonPosition('p1', { x: 0, y: 0 })
    await switchToB({
      persons: [makePerson({ id: 'p1', canvasId: 'c2', x: 5, y: 6 })],
      relationships: [],
    })

    pending.resolve(makePerson({ id: 'p1', canvasId: 'c1', x: 10, y: 20 }))
    await saving

    expect(api.updatePosition).toHaveBeenCalledWith('c1', 'p1', 10, 20)
    expect(positionOf('p1')).toEqual({ x: 5, y: 6 })
    expect(useGraphStore.getState().toast).toBeNull()
  })

  it('does not let a stale position save failure roll back or toast on the new canvas', async () => {
    await seedPerson(makePerson({ x: 0, y: 0 }))
    useGraphStore.getState().movePersonLocal('p1', 10, 20)
    const pending = deferred<Person>()
    vi.mocked(api.updatePosition).mockReturnValueOnce(pending.promise)

    const saving = useGraphStore.getState().savePersonPosition('p1', { x: 0, y: 0 })
    await switchToB({
      persons: [makePerson({ id: 'p1', canvasId: 'c2', x: 5, y: 6 })],
      relationships: [],
    })

    pending.reject(new Error('旧画布保存失败'))
    await saving

    expect(positionOf('p1')).toEqual({ x: 5, y: 6 })
    expect(useGraphStore.getState().toast).toBeNull()
  })

  it('throws when there is no selected canvas', async () => {
    useGraphStore.setState({ currentCanvasId: null })

    await expect(useGraphStore.getState().createPerson(personInput)).rejects.toThrow('未选择画布')
    expect(api.createPerson).not.toHaveBeenCalled()
  })
})

describe('canvas management actions', () => {
  it('createCanvas refreshes the list and switches to the new canvas', async () => {
    useGraphStore.setState({ canvases: [canvasA, canvasB], currentCanvasId: 'c1' })
    vi.mocked(api.createCanvas).mockResolvedValueOnce(canvasC)
    vi.mocked(api.getCanvases).mockResolvedValueOnce([canvasA, canvasB, canvasC])
    vi.mocked(api.getGraph).mockResolvedValueOnce({
      persons: [makePerson({ id: 'p3', canvasId: 'c3' })],
      relationships: [],
    })

    const created = await useGraphStore.getState().createCanvas('画布三')

    expect(created).toEqual(canvasC)
    expect(api.createCanvas).toHaveBeenCalledWith({ name: '画布三' })
    expect(api.getCanvases).toHaveBeenCalled()
    const state = useGraphStore.getState()
    expect(state.canvases).toEqual([canvasA, canvasB, canvasC])
    expect(state.currentCanvasId).toBe('c3')
    expect(state.persons.p3).toBeDefined()
    expect(storage.getItem('xtree.currentCanvasId')).toBe('c3')
  })

  it('renameCanvas updates the canvas list and current canvas name', async () => {
    useGraphStore.setState({ canvases: [canvasA, canvasB], currentCanvasId: 'c1' })
    const renamed = makeCanvas({ ...canvasA, name: '新名称' })
    vi.mocked(api.renameCanvas).mockResolvedValueOnce(renamed)

    const result = await useGraphStore.getState().renameCanvas('c1', '新名称')

    expect(result).toEqual(renamed)
    expect(api.renameCanvas).toHaveBeenCalledWith('c1', { name: '新名称' })
    const state = useGraphStore.getState()
    expect(state.canvases).toEqual([renamed, canvasB])
    expect(state.currentCanvasId).toBe('c1')
  })

  it('deleteCanvas of the current canvas switches to the first remaining canvas and loads it', async () => {
    await seedPerson(makePerson())
    useGraphStore.setState({
      canvases: [canvasA, canvasB],
      selectedPersonId: 'p1',
      drawerOpen: true,
    })
    vi.mocked(api.deleteCanvas).mockResolvedValueOnce({ id: 'c1' })
    vi.mocked(api.getGraph).mockResolvedValueOnce({
      persons: [makePerson({ id: 'p2', canvasId: 'c2' })],
      relationships: [],
    })

    await useGraphStore.getState().deleteCanvas('c1')

    expect(api.deleteCanvas).toHaveBeenCalledWith('c1')
    const state = useGraphStore.getState()
    expect(state.canvases).toEqual([canvasB])
    expect(state.currentCanvasId).toBe('c2')
    expect(state.persons.p2).toBeDefined()
    expect(state.persons.p1).toBeUndefined()
    expect(state.selectedPersonId).toBeNull()
    expect(state.drawerOpen).toBe(false)
    expect(state.loading).toBe(false)
    expect(api.getGraph).toHaveBeenCalledWith('c2')
    expect(storage.getItem('xtree.currentCanvasId')).toBe('c2')
  })

  it('deleteCanvas of a non-current canvas keeps the current canvas intact', async () => {
    await seedPerson(makePerson())
    useGraphStore.setState({ canvases: [canvasA, canvasB], currentCanvasId: 'c1' })
    vi.mocked(api.deleteCanvas).mockResolvedValueOnce({ id: 'c2' })
    vi.mocked(api.getGraph).mockClear()

    await useGraphStore.getState().deleteCanvas('c2')

    const state = useGraphStore.getState()
    expect(state.canvases).toEqual([canvasA])
    expect(state.currentCanvasId).toBe('c1')
    expect(state.persons.p1).toBeDefined()
    expect(api.getGraph).not.toHaveBeenCalled()
  })

  it('deleteCanvas of the last canvas clears state safely', async () => {
    useGraphStore.setState({
      canvases: [canvasA],
      currentCanvasId: 'c1',
      persons: { p1: makePerson() },
      relationships: { r1: makeRelationship() },
      selectedPersonId: 'p1',
      selectedEdgeId: 'r1',
      drawerOpen: true,
    })
    vi.mocked(api.deleteCanvas).mockResolvedValueOnce({ id: 'c1' })

    await useGraphStore.getState().deleteCanvas('c1')

    const state = useGraphStore.getState()
    expect(state.canvases).toEqual([])
    expect(state.currentCanvasId).toBeNull()
    expect(state.persons).toEqual({})
    expect(state.relationships).toEqual({})
    expect(state.selectedPersonId).toBeNull()
    expect(state.selectedEdgeId).toBeNull()
    expect(state.drawerOpen).toBe(false)
    expect(state.loading).toBe(false)
    expect(state.loadError).toBeNull()
    expect(api.getGraph).not.toHaveBeenCalled()
  })
})

describe('selection and multi-select', () => {
  it('selectPerson selects a single card, opens the drawer and clears edge selection', () => {
    useGraphStore.setState({
      persons: { p1: makePerson(), p2: makePerson({ id: 'p2' }) },
      selectedEdgeId: 'spouse:r1',
    })

    useGraphStore.getState().selectPerson('p1')

    const state = useGraphStore.getState()
    expect(state.selectedPersonId).toBe('p1')
    expect(state.selectedPersonIds).toEqual(['p1'])
    expect(state.drawerOpen).toBe(true)
    expect(state.selectedEdgeId).toBeNull()
  })

  it('setSelectedPersonIds deduplicates, ignores unknown ids, and closes the drawer for multi-select', () => {
    useGraphStore.setState({
      persons: {
        p1: makePerson(),
        p2: makePerson({ id: 'p2' }),
        p3: makePerson({ id: 'p3' }),
      },
    })
    useGraphStore.getState().selectPerson('p1')
    useGraphStore.setState({ selectedEdgeId: 'spouse:r1' })

    useGraphStore.getState().setSelectedPersonIds(['p3', 'p1', 'p3', 'missing'])

    const state = useGraphStore.getState()
    expect(state.selectedPersonIds).toEqual(['p3', 'p1'])
    expect(state.selectedPersonId).toBeNull()
    expect(state.drawerOpen).toBe(false)
    expect(state.selectedEdgeId).toBeNull()
  })

  it('setSelectedPersonIds keeps the drawer when the focused person is the only selection', () => {
    useGraphStore.setState({
      persons: { p1: makePerson(), p2: makePerson({ id: 'p2' }) },
    })
    useGraphStore.getState().selectPerson('p1')

    useGraphStore.getState().setSelectedPersonIds(['p1'])

    const state = useGraphStore.getState()
    expect(state.selectedPersonIds).toEqual(['p1'])
    expect(state.selectedPersonId).toBe('p1')
    expect(state.drawerOpen).toBe(true)
  })

  it('setSelectedPersonIds is a no-op when the selected set is unchanged', () => {
    useGraphStore.setState({
      persons: { p1: makePerson(), p2: makePerson({ id: 'p2' }) },
      selectedPersonIds: ['p1', 'p2'],
    })
    const before = useGraphStore.getState()

    useGraphStore.getState().setSelectedPersonIds(['p2', 'p1'])

    expect(useGraphStore.getState()).toBe(before)
  })

  it('selectEdge and closeDrawer clear card selection', () => {
    useGraphStore.setState({
      persons: { p1: makePerson(), p2: makePerson({ id: 'p2' }) },
      selectedPersonIds: ['p1', 'p2'],
    })
    useGraphStore.getState().selectEdge('spouse:r1')
    expect(useGraphStore.getState().selectedPersonIds).toEqual([])
    expect(useGraphStore.getState().selectedEdgeId).toBe('spouse:r1')

    useGraphStore.getState().selectPerson('p1')
    useGraphStore.getState().closeDrawer()
    const state = useGraphStore.getState()
    expect(state.selectedPersonIds).toEqual([])
    expect(state.selectedPersonId).toBeNull()
    expect(state.drawerOpen).toBe(false)
  })

  it('clearSelection clears multi-select and edge selection', () => {
    useGraphStore.setState({
      selectedPersonIds: ['p1', 'p2'],
      selectedPersonId: 'p1',
      drawerOpen: true,
    })
    useGraphStore.getState().clearSelection()
    const state = useGraphStore.getState()
    expect(state.selectedPersonIds).toEqual([])
    expect(state.selectedPersonId).toBeNull()
    expect(state.drawerOpen).toBe(false)
    expect(state.selectedEdgeId).toBeNull()
  })

  it('deletePerson removes the deleted id from multi-selection and keeps other selected ids', async () => {
    useGraphStore.setState({
      persons: {
        p1: makePerson(),
        p2: makePerson({ id: 'p2' }),
        p3: makePerson({ id: 'p3' }),
      },
      selectedPersonId: 'p1',
      selectedPersonIds: ['p1', 'p2', 'p3'],
      drawerOpen: true,
    })
    vi.mocked(api.deletePerson).mockResolvedValueOnce({ id: 'p1' })

    await useGraphStore.getState().deletePerson('p1')

    const state = useGraphStore.getState()
    expect(state.selectedPersonIds).toEqual(['p2', 'p3'])
    expect(state.selectedPersonId).toBeNull()
    expect(state.drawerOpen).toBe(false)
  })
})

describe('movePersonsLocal', () => {
  it('updates multiple persons in one batch and ignores missing ids or no-op moves', () => {
    useGraphStore.setState({
      persons: {
        p1: makePerson({ x: 0, y: 0 }),
        p2: makePerson({ id: 'p2', x: 1, y: 2 }),
        p3: makePerson({ id: 'p3', x: 5, y: 6 }),
      },
    })
    const before = useGraphStore.getState().persons

    useGraphStore.getState().movePersonsLocal([
      { id: 'p1', x: 10, y: 20 },
      { id: 'p3', x: 5, y: 6 },
      { id: 'missing', x: 9, y: 9 },
    ])

    const after = useGraphStore.getState().persons
    expect(after).not.toBe(before)
    expect(after.p1.x).toBe(10)
    expect(after.p1.y).toBe(20)
    expect(after.p2).toBe(before.p2)
    expect(after.p3).toBe(before.p3)
  })

  it('is a no-op when no person actually changes', () => {
    useGraphStore.setState({
      persons: { p1: makePerson({ x: 0, y: 0 }) },
    })
    const before = useGraphStore.getState()

    useGraphStore.getState().movePersonsLocal([
      { id: 'p1', x: 0, y: 0 },
      { id: 'missing', x: 1, y: 1 },
    ])

    expect(useGraphStore.getState()).toBe(before)
  })
})

describe('savePersonPosition', () => {
  it('updates the persisted baseline after a successful save and rolls back to it on later failure', async () => {
    await seedPerson(makePerson({ x: 0, y: 0 }))
    useGraphStore.getState().movePersonLocal('p1', 10, 20)
    vi.mocked(api.updatePosition).mockResolvedValueOnce(makePerson({ x: 10, y: 20 }))

    await useGraphStore.getState().savePersonPosition('p1', { x: 0, y: 0 })
    expect(positionOf()).toEqual({ x: 10, y: 20 })
    expect(api.updatePosition).toHaveBeenCalledWith('c1', 'p1', 10, 20)

    useGraphStore.getState().movePersonLocal('p1', 30, 40)
    vi.mocked(api.updatePosition).mockRejectedValueOnce(new Error('保存失败'))
    // The drag-local prev is intentionally stale to prove persisted baseline wins.
    await useGraphStore.getState().savePersonPosition('p1', { x: 999, y: 999 })

    expect(positionOf()).toEqual({ x: 10, y: 20 })
    expect(useGraphStore.getState().toast).toBe('保存失败')
  })

  it('rolls back to the last confirmed persisted position instead of prev and sets toast', async () => {
    await seedPerson(makePerson({ x: 0, y: 0 }))
    useGraphStore.getState().movePersonLocal('p1', 10, 20)
    vi.mocked(api.updatePosition).mockRejectedValueOnce(new Error('网络错误'))

    await useGraphStore.getState().savePersonPosition('p1', { x: 5, y: 5 })

    expect(positionOf()).toEqual({ x: 0, y: 0 })
    expect(useGraphStore.getState().toast).toBe('网络错误')
  })

  it('handles overlapping saves: stale failure does not clobber, latest failure rolls back to persisted baseline', async () => {
    await seedPerson(makePerson({ x: 0, y: 0 }))

    useGraphStore.getState().movePersonLocal('p1', 10, 0)
    const finish1 = deferred<Person>()
    vi.mocked(api.updatePosition).mockReturnValueOnce(finish1.promise)
    const save1 = useGraphStore.getState().savePersonPosition('p1', { x: 0, y: 0 })

    useGraphStore.getState().movePersonLocal('p1', 20, 0)
    const finish2 = deferred<Person>()
    vi.mocked(api.updatePosition).mockReturnValueOnce(finish2.promise)
    const save2 = useGraphStore.getState().savePersonPosition('p1', { x: 10, y: 0 })

    finish1.reject(new Error('save1 failed'))
    await save1
    expect(positionOf()).toEqual({ x: 20, y: 0 })
    expect(useGraphStore.getState().toast).toBeNull()

    finish2.reject(new Error('save2 failed'))
    await save2
    expect(positionOf()).toEqual({ x: 0, y: 0 })
    expect(useGraphStore.getState().toast).toBe('save2 failed')
  })

  it('does not roll back while a newer drag is in progress', async () => {
    await seedPerson(makePerson({ x: 0, y: 0 }))
    useGraphStore.getState().movePersonLocal('p1', 10, 0)
    const finish = deferred<Person>()
    vi.mocked(api.updatePosition).mockReturnValueOnce(finish.promise)
    const save = useGraphStore.getState().savePersonPosition('p1', { x: 0, y: 0 })

    useGraphStore.getState().movePersonLocal('p1', 20, 0)
    finish.reject(new Error('保存失败'))
    await save

    expect(positionOf()).toEqual({ x: 20, y: 0 })
    expect(useGraphStore.getState().toast).toBe('保存失败')
  })

  it('ignores out-of-order success responses without overwriting newer local position', async () => {
    await seedPerson(makePerson({ x: 0, y: 0 }))

    useGraphStore.getState().movePersonLocal('p1', 10, 0)
    const finish1 = deferred<Person>()
    vi.mocked(api.updatePosition).mockReturnValueOnce(finish1.promise)
    const save1 = useGraphStore.getState().savePersonPosition('p1', { x: 0, y: 0 })

    useGraphStore.getState().movePersonLocal('p1', 20, 0)
    const finish2 = deferred<Person>()
    vi.mocked(api.updatePosition).mockReturnValueOnce(finish2.promise)
    const save2 = useGraphStore.getState().savePersonPosition('p1', { x: 10, y: 0 })

    finish2.resolve(makePerson({ x: 20, y: 0 }))
    await save2
    expect(positionOf()).toEqual({ x: 20, y: 0 })

    finish1.resolve(makePerson({ x: 10, y: 0 }))
    await save1
    expect(positionOf()).toEqual({ x: 20, y: 0 })
  })

  it('does not overwrite a newer local position when the latest save succeeds mid-drag', async () => {
    await seedPerson(makePerson({ x: 0, y: 0 }))
    useGraphStore.getState().movePersonLocal('p1', 10, 0)
    const finish = deferred<Person>()
    vi.mocked(api.updatePosition).mockReturnValueOnce(finish.promise)
    const save = useGraphStore.getState().savePersonPosition('p1', { x: 0, y: 0 })

    useGraphStore.getState().movePersonLocal('p1', 30, 0)
    finish.resolve(makePerson({ x: 10, y: 0 }))
    await save

    expect(positionOf()).toEqual({ x: 30, y: 0 })
  })

  it('does not alias a stale position save sequence after switching away and back', async () => {
    await seedPerson(makePerson({ x: 0, y: 0 }))
    useGraphStore.getState().movePersonLocal('p1', 10, 20)
    const oldSave = deferred<Person>()
    vi.mocked(api.updatePosition).mockReturnValueOnce(oldSave.promise)
    const savingOld = useGraphStore.getState().savePersonPosition('p1', { x: 0, y: 0 })

    await switchToB()
    vi.mocked(api.getGraph).mockResolvedValueOnce({
      persons: [makePerson({ x: 10, y: 20 })],
      relationships: [],
    })
    await useGraphStore.getState().switchCanvas(canvasA.id)

    useGraphStore.getState().movePersonLocal('p1', 30, 40)
    const newSave = deferred<Person>()
    vi.mocked(api.updatePosition).mockReturnValueOnce(newSave.promise)
    const savingNew = useGraphStore.getState().savePersonPosition('p1', { x: 10, y: 20 })

    newSave.resolve(makePerson({ x: 30, y: 40 }))
    await savingNew
    expect(positionOf()).toEqual({ x: 30, y: 40 })

    oldSave.resolve(makePerson({ x: 10, y: 20 }))
    await savingOld

    useGraphStore.getState().movePersonLocal('p1', 50, 60)
    vi.mocked(api.updatePosition).mockRejectedValueOnce(new Error('保存失败'))
    await useGraphStore.getState().savePersonPosition('p1', { x: 30, y: 40 })

    expect(positionOf()).toEqual({ x: 30, y: 40 })
    expect(useGraphStore.getState().toast).toBe('保存失败')
  })
})

describe('selected edge cleanup on deletion', () => {
  it('clears selected spouse edge when its relationship is deleted', async () => {
    useGraphStore.setState({
      relationships: { r1: makeRelationship() },
      selectedEdgeId: 'spouse:r1',
    })
    vi.mocked(api.deleteRelationship).mockResolvedValueOnce({ id: 'r1' })

    await useGraphStore.getState().deleteRelationship('r1')

    expect(api.deleteRelationship).toHaveBeenCalledWith('c1', 'r1')
    expect(useGraphStore.getState().selectedEdgeId).toBeNull()
    expect(useGraphStore.getState().relationships.r1).toBeUndefined()
  })

  it('keeps selected family edge when an unrelated spouse relationship is deleted', async () => {
    useGraphStore.setState({
      relationships: {
        r1: makeRelationship(),
        r2: makeRelationship({
          id: 'r2',
          type: 'parent_child',
          parentType: 'biological',
          parentRole: 'father',
        }),
      },
      selectedEdgeId: 'family:g1',
    })
    vi.mocked(api.deleteRelationship).mockResolvedValueOnce({ id: 'r1' })

    await useGraphStore.getState().deleteRelationship('r1')

    expect(useGraphStore.getState().selectedEdgeId).toBe('family:g1')
  })

  it('clears selected family edge when a parent-child relationship is deleted', async () => {
    useGraphStore.setState({
      relationships: {
        r2: makeRelationship({
          id: 'r2',
          type: 'parent_child',
          parentType: 'biological',
          parentRole: 'father',
        }),
      },
      selectedEdgeId: 'family:g1',
    })
    vi.mocked(api.deleteRelationship).mockResolvedValueOnce({ id: 'r2' })

    await useGraphStore.getState().deleteRelationship('r2')

    expect(useGraphStore.getState().selectedEdgeId).toBeNull()
  })

  it('clears selected spouse edge when an endpoint person is deleted', async () => {
    useGraphStore.setState({
      persons: {
        p1: makePerson(),
        p2: makePerson({ id: 'p2' }),
        p3: makePerson({ id: 'p3' }),
      },
      relationships: {
        r1: makeRelationship(),
        r2: makeRelationship({ id: 'r2', fromPersonId: 'p2', toPersonId: 'p3' }),
      },
      selectedEdgeId: 'spouse:r1',
    })
    vi.mocked(api.deletePerson).mockResolvedValueOnce({ id: 'p1' })

    await useGraphStore.getState().deletePerson('p1')

    expect(api.deletePerson).toHaveBeenCalledWith('c1', 'p1')
    expect(useGraphStore.getState().selectedEdgeId).toBeNull()
    expect(useGraphStore.getState().relationships).toEqual({
      r2: expect.objectContaining({ id: 'r2' }),
    })
  })

  it('clears selected family edge when a related person is deleted', async () => {
    useGraphStore.setState({
      persons: {
        p1: makePerson(),
        p2: makePerson({ id: 'p2' }),
      },
      relationships: {
        r2: makeRelationship({
          id: 'r2',
          type: 'parent_child',
          parentType: 'biological',
          parentRole: 'father',
        }),
      },
      selectedEdgeId: 'family:g1',
    })
    vi.mocked(api.deletePerson).mockResolvedValueOnce({ id: 'p1' })

    await useGraphStore.getState().deletePerson('p1')

    expect(useGraphStore.getState().selectedEdgeId).toBeNull()
  })
})

describe('persisted position lifecycle', () => {
  it('initializes baseline from loadGraph and removes it on deletePerson', async () => {
    await seedPerson(makePerson({ x: 5, y: 6 }))
    vi.mocked(api.deletePerson).mockResolvedValueOnce({ id: 'p1' })
    await useGraphStore.getState().deletePerson('p1')

    expect(useGraphStore.getState().persons.p1).toBeUndefined()

    // Re-creating a person with the same id establishes a fresh baseline.
    await seedPerson(makePerson({ x: 1, y: 2 }))
    useGraphStore.getState().movePersonLocal('p1', 7, 8)
    vi.mocked(api.updatePosition).mockRejectedValueOnce(new Error('失败'))
    await useGraphStore.getState().savePersonPosition('p1', { x: 100, y: 100 })

    expect(positionOf()).toEqual({ x: 1, y: 2 })
  })

  it('initializes baseline from createPerson', async () => {
    const created = makePerson({ id: 'p2', x: 3, y: 4 })
    vi.mocked(api.createPerson).mockResolvedValueOnce(created)
    await useGraphStore.getState().createPerson({ ...personInput, x: 3, y: 4 })

    useGraphStore.getState().movePersonLocal('p2', 9, 9)
    vi.mocked(api.updatePosition).mockRejectedValueOnce(new Error('失败'))
    await useGraphStore.getState().savePersonPosition('p2', { x: 8, y: 8 })

    expect(positionOf('p2')).toEqual({ x: 3, y: 4 })
    expect(api.createPerson).toHaveBeenCalledWith('c1', expect.objectContaining({ name: '新人物' }))
  })
})


function makeEvent(overrides: Partial<PersonEvent> = {}): PersonEvent {
  return {
    id: 'e1',
    canvasId: 'c1',
    personId: 'p1',
    type: 'migration',
    title: '迁居',
    eventDate: '1990-05',
    location: '上海',
    description: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

function makeSource(overrides: Partial<PersonSource> = {}): PersonSource {
  return {
    id: 's1',
    canvasId: 'c1',
    personId: 'p1',
    sourceType: 'genealogy',
    title: '族谱',
    provider: null,
    reliability: 'medium',
    description: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

function makeMedia(overrides: Partial<PersonMedia> = {}): PersonMedia {
  return {
    id: 'm1',
    canvasId: 'c1',
    personId: 'p1',
    mediaType: 'image',
    title: '照片',
    url: '/uploads/a.jpg',
    fileName: 'a.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 100,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

const eventInput: PersonEventInput = {
  type: 'career',
  title: '任职',
  eventDate: '1980',
  location: '',
  description: '',
}

const sourceInput: PersonSourceInput = {
  sourceType: 'oral',
  title: '口述',
  provider: '',
  reliability: 'low',
  description: '',
}

describe('person records lifecycle', () => {
  it('loads records from graph and applies CRUD actions to state', async () => {
    const event = makeEvent()
    const source = makeSource()
    const media = makeMedia()
    vi.mocked(api.getGraph).mockResolvedValueOnce({
      persons: [makePerson()],
      relationships: [],
      events: [event],
      sources: [source],
      media: [media],
    })
    await useGraphStore.getState().loadGraph()
    let state = useGraphStore.getState()
    expect(state.events.e1).toEqual(event)
    expect(state.sources.s1).toEqual(source)
    expect(state.media.m1).toEqual(media)

    const createdEvent = makeEvent({ id: 'e2', title: '任职' })
    vi.mocked(api.createEvent).mockResolvedValueOnce(createdEvent)
    await useGraphStore.getState().createEvent('p1', eventInput)
    expect(api.createEvent).toHaveBeenCalledWith('c1', 'p1', eventInput)
    expect(useGraphStore.getState().events.e2).toEqual(createdEvent)

    const updatedEvent = { ...createdEvent, title: '新任职' }
    vi.mocked(api.updateEvent).mockResolvedValueOnce(updatedEvent)
    await useGraphStore.getState().updateEvent('e2', eventInput)
    expect(api.updateEvent).toHaveBeenCalledWith('c1', 'e2', eventInput)
    expect(useGraphStore.getState().events.e2.title).toBe('新任职')

    vi.mocked(api.deleteEvent).mockResolvedValueOnce({ id: 'e2' })
    await useGraphStore.getState().deleteEvent('e2')
    expect(useGraphStore.getState().events.e2).toBeUndefined()

    const createdSource = makeSource({ id: 's2', title: '口述' })
    vi.mocked(api.createSource).mockResolvedValueOnce(createdSource)
    await useGraphStore.getState().createSource('p1', sourceInput)
    expect(api.createSource).toHaveBeenCalledWith('c1', 'p1', sourceInput)
    expect(useGraphStore.getState().sources.s2).toEqual(createdSource)

    const updatedSource = { ...createdSource, title: '新口述' }
    vi.mocked(api.updateSource).mockResolvedValueOnce(updatedSource)
    await useGraphStore.getState().updateSource('s2', sourceInput)
    expect(api.updateSource).toHaveBeenCalledWith('c1', 's2', sourceInput)
    expect(useGraphStore.getState().sources.s2.title).toBe('新口述')

    vi.mocked(api.deleteSource).mockResolvedValueOnce({ id: 's2' })
    await useGraphStore.getState().deleteSource('s2')
    expect(useGraphStore.getState().sources.s2).toBeUndefined()

    const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' })
    const uploaded = makeMedia({ id: 'm2', title: '新照片' })
    vi.mocked(api.uploadMedia).mockResolvedValueOnce(uploaded)
    await useGraphStore.getState().uploadMedia('p1', file, ' 新照片 ')
    expect(api.uploadMedia).toHaveBeenCalledWith('c1', 'p1', file, ' 新照片 ')
    expect(useGraphStore.getState().media.m2).toEqual(uploaded)

    const renamed = { ...uploaded, title: '改名' }
    vi.mocked(api.updateMedia).mockResolvedValueOnce(renamed)
    await useGraphStore.getState().updateMediaTitle('m2', '改名')
    expect(api.updateMedia).toHaveBeenCalledWith('c1', 'm2', '改名')
    expect(useGraphStore.getState().media.m2.title).toBe('改名')

    vi.mocked(api.deleteMedia).mockResolvedValueOnce({ id: 'm2' })
    await useGraphStore.getState().deleteMedia('m2')
    expect(useGraphStore.getState().media.m2).toBeUndefined()

    state = useGraphStore.getState()
    expect(state.events.e1).toBeDefined()
    expect(state.sources.s1).toBeDefined()
    expect(state.media.m1).toBeDefined()
  })

  it('ignores stale canvas record responses', async () => {
    await seedPerson(makePerson())
    const pending = deferred<PersonEvent>()
    vi.mocked(api.createEvent).mockReturnValueOnce(pending.promise)
    const creating = useGraphStore.getState().createEvent('p1', eventInput)
    await switchToB({ persons: [makePerson({ id: 'p2', canvasId: 'c2' })], relationships: [] })
    pending.resolve(makeEvent({ id: 'stale', canvasId: 'c1' }))
    await creating
    expect(useGraphStore.getState().events.stale).toBeUndefined()
  })

  it('deletePerson clears records that belong to the deleted person only', async () => {
    useGraphStore.setState({
      persons: { p1: makePerson(), p2: makePerson({ id: 'p2' }) },
      events: {
        e1: makeEvent({ id: 'e1', personId: 'p1' }),
        e2: makeEvent({ id: 'e2', personId: 'p2' }),
      },
      sources: {
        s1: makeSource({ id: 's1', personId: 'p1' }),
        s2: makeSource({ id: 's2', personId: 'p2' }),
      },
      media: {
        m1: makeMedia({ id: 'm1', personId: 'p1' }),
        m2: makeMedia({ id: 'm2', personId: 'p2' }),
      },
    })
    vi.mocked(api.deletePerson).mockResolvedValueOnce({ id: 'p1' })
    await useGraphStore.getState().deletePerson('p1')
    const state = useGraphStore.getState()
    expect(state.events).toEqual({ e2: expect.objectContaining({ id: 'e2' }) })
    expect(state.sources).toEqual({ s2: expect.objectContaining({ id: 's2' }) })
    expect(state.media).toEqual({ m2: expect.objectContaining({ id: 'm2' }) })
  })
})

describe('export and import', () => {
  const exportDoc = {
    format: 'xtree-export',
    version: 1,
    exportedAt: '2026-12-21T00:00:00Z',
    canvases: [{ name: '画布一', persons: [], relationships: [], events: [], sources: [], media: [] }],
  }

  it('exports the current canvas via the API', async () => {
    vi.mocked(api.exportCanvas).mockResolvedValueOnce(exportDoc)
    const doc = await useGraphStore.getState().exportCurrentCanvas()
    expect(api.exportCanvas).toHaveBeenCalledWith('c1')
    expect(doc).toEqual(exportDoc)
  })

  it('rejects exporting when no canvas is selected', async () => {
    useGraphStore.setState({ currentCanvasId: null })
    await expect(useGraphStore.getState().exportCurrentCanvas()).rejects.toThrow('未选择画布')
    expect(api.exportCanvas).not.toHaveBeenCalled()
  })

  it('exports all canvases via the API', async () => {
    const allDoc = { ...exportDoc, canvases: [...exportDoc.canvases, { ...exportDoc.canvases[0], name: '画布二' }] }
    vi.mocked(api.exportAll).mockResolvedValueOnce(allDoc)
    const doc = await useGraphStore.getState().exportAllCanvases()
    expect(api.exportAll).toHaveBeenCalledTimes(1)
    expect(doc.canvases).toHaveLength(2)
  })

  it('imports data, refreshes canvases and switches to the imported canvas', async () => {
    const importedCanvas = makeCanvas({ id: 'c3', name: '画布一（导入）' })
    const result = {
      canvases: [importedCanvas],
      personCount: 1,
      relationshipCount: 0,
      eventCount: 0,
      sourceCount: 0,
      mediaCount: 0,
    }
    const importedPerson = makePerson({ id: 'p9', canvasId: 'c3', name: '导入人物' })
    vi.mocked(api.importData).mockResolvedValueOnce(result)
    vi.mocked(api.getCanvases).mockResolvedValueOnce([canvasA, canvasB, importedCanvas])
    vi.mocked(api.getGraph).mockResolvedValueOnce({ persons: [importedPerson], relationships: [] })

    const res = await useGraphStore.getState().importData(exportDoc)
    expect(api.importData).toHaveBeenCalledWith(exportDoc)
    expect(api.getCanvases).toHaveBeenCalledTimes(1)
    expect(res).toEqual(result)
    const state = useGraphStore.getState()
    expect(state.canvases.map((c) => c.id)).toEqual(['c1', 'c2', 'c3'])
    expect(state.currentCanvasId).toBe('c3')
    expect(state.persons.p9?.name).toBe('导入人物')
    expect(state.loading).toBe(false)
    expect(storage.getItem('xtree.currentCanvasId')).toBe('c3')
  })

  it('exports current and all canvases as ZIP blobs', async () => {
    const canvasBlob = new Blob(['zip-canvas'], { type: 'application/zip' })
    const allBlob = new Blob(['zip-all'], { type: 'application/zip' })
    vi.mocked(api.exportCanvasZip).mockResolvedValueOnce(canvasBlob)
    vi.mocked(api.exportAllZip).mockResolvedValueOnce(allBlob)
    expect(await useGraphStore.getState().exportCurrentCanvasZip()).toBe(canvasBlob)
    expect(api.exportCanvasZip).toHaveBeenCalledWith('c1')
    expect(await useGraphStore.getState().exportAllCanvasesZip()).toBe(allBlob)
    expect(api.exportAllZip).toHaveBeenCalledTimes(1)
  })

  it('rejects ZIP export when no canvas is selected', async () => {
    useGraphStore.setState({ currentCanvasId: null })
    await expect(useGraphStore.getState().exportCurrentCanvasZip()).rejects.toThrow('未选择画布')
    expect(api.exportCanvasZip).not.toHaveBeenCalled()
  })

  it('imports ZIP file, refreshes canvases and switches to the imported canvas', async () => {
    const importedCanvas = makeCanvas({ id: 'c3', name: '画布一（导入）' })
    const result = {
      canvases: [importedCanvas],
      personCount: 1,
      relationshipCount: 0,
      eventCount: 0,
      sourceCount: 0,
      mediaCount: 1,
      resourceCount: 2,
      missingResourceCount: 0,
    }
    const importedPerson = makePerson({ id: 'p9', canvasId: 'c3', name: 'ZIP人物' })
    const file = new File(['zip-bytes'], 'export.zip', { type: 'application/zip' })
    vi.mocked(api.importZip).mockResolvedValueOnce(result)
    vi.mocked(api.getCanvases).mockResolvedValueOnce([canvasA, importedCanvas])
    vi.mocked(api.getGraph).mockResolvedValueOnce({ persons: [importedPerson], relationships: [] })

    const res = await useGraphStore.getState().importZipData(file)
    expect(api.importZip).toHaveBeenCalledWith(file)
    expect(res).toEqual(result)
    const state = useGraphStore.getState()
    expect(state.canvases.map((c) => c.id)).toEqual(['c1', 'c3'])
    expect(state.currentCanvasId).toBe('c3')
    expect(state.persons.p9?.name).toBe('ZIP人物')
    expect(storage.getItem('xtree.currentCanvasId')).toBe('c3')
  })

  it('leaves the current canvas unchanged when ZIP import rejects', async () => {
    await seedPerson(makePerson())
    const file = new File(['bad'], 'bad.zip', { type: 'application/zip' })
    vi.mocked(api.importZip).mockRejectedValueOnce(new Error('压缩包格式错误'))
    await expect(useGraphStore.getState().importZipData(file)).rejects.toThrow('压缩包格式错误')
    expect(useGraphStore.getState().currentCanvasId).toBe('c1')
  })

  it('leaves the current canvas unchanged when the import API rejects', async () => {
    await seedPerson(makePerson())
    vi.mocked(api.importData).mockRejectedValueOnce(new Error('不是有效的 xtree 导出文件'))
    await expect(useGraphStore.getState().importData({})).rejects.toThrow('不是有效的 xtree 导出文件')
    expect(api.getCanvases).not.toHaveBeenCalled()
    expect(useGraphStore.getState().currentCanvasId).toBe('c1')
    expect(useGraphStore.getState().persons.p1?.name).toBe('测试')
  })
})
