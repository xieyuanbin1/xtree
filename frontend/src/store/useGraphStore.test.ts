import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import type { Person, Relationship } from '../types'
import { __resetGraphStoreForTests, useGraphStore } from './useGraphStore'

vi.mock('../api/client', () => ({
  api: {
    getGraph: vi.fn(),
    updatePosition: vi.fn(),
    createPerson: vi.fn(),
    updatePerson: vi.fn(),
    deletePerson: vi.fn(),
    uploadAvatar: vi.fn(),
    createRelationship: vi.fn(),
    updateRelationship: vi.fn(),
    deleteRelationship: vi.fn(),
  },
}))

function makePerson(overrides: Partial<Person> = {}): Person {
  return {
    id: 'p1',
    name: '测试',
    avatarUrl: null,
    gender: 'unknown',
    birthDate: null,
    deathDate: null,
    isDeceased: false,
    address: null,
    occupation: null,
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
    type: 'spouse',
    fromPersonId: 'p1',
    toPersonId: 'p2',
    isDivorced: false,
    marriageDate: null,
    divorceDate: null,
    parentType: null,
    parentRole: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  }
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

async function seedPerson(person: Person): Promise<void> {
  vi.mocked(api.getGraph).mockResolvedValueOnce({ persons: [person], relationships: [] })
  await useGraphStore.getState().loadGraph()
}

function positionOf(id = 'p1'): { x: number; y: number } {
  const person = useGraphStore.getState().persons[id]
  return { x: person.x, y: person.y }
}

beforeEach(() => {
  __resetGraphStoreForTests()
  vi.clearAllMocks()
  useGraphStore.setState({
    persons: {},
    relationships: {},
    selectedPersonId: null,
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
})

describe('savePersonPosition', () => {
  it('updates the persisted baseline after a successful save and rolls back to it on later failure', async () => {
    await seedPerson(makePerson({ x: 0, y: 0 }))
    useGraphStore.getState().movePersonLocal('p1', 10, 20)
    vi.mocked(api.updatePosition).mockResolvedValueOnce(makePerson({ x: 10, y: 20 }))

    await useGraphStore.getState().savePersonPosition('p1', { x: 0, y: 0 })
    expect(positionOf()).toEqual({ x: 10, y: 20 })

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
})

describe('selected edge cleanup on deletion', () => {
  it('clears selected spouse edge when its relationship is deleted', async () => {
    useGraphStore.setState({
      relationships: { r1: makeRelationship() },
      selectedEdgeId: 'spouse:r1',
    })
    vi.mocked(api.deleteRelationship).mockResolvedValueOnce({ id: 'r1' })

    await useGraphStore.getState().deleteRelationship('r1')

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
    await useGraphStore.getState().createPerson({
      name: '新人物',
      avatarUrl: '',
      gender: 'unknown',
      birthDate: '',
      deathDate: '',
      isDeceased: false,
      address: '',
      occupation: '',
      x: 3,
      y: 4,
    })

    useGraphStore.getState().movePersonLocal('p2', 9, 9)
    vi.mocked(api.updatePosition).mockRejectedValueOnce(new Error('失败'))
    await useGraphStore.getState().savePersonPosition('p2', { x: 8, y: 8 })

    expect(positionOf('p2')).toEqual({ x: 3, y: 4 })
  })
})
