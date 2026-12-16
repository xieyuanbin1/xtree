import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CURRENT_CANVAS_STORAGE_KEY,
  readSavedCanvasId,
  saveCanvasId,
} from './canvasStorage'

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

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('canvasStorage', () => {
  it('reads and writes the current canvas id', () => {
    vi.stubGlobal('localStorage', createMemoryStorage())

    expect(readSavedCanvasId()).toBeNull()
    saveCanvasId('canvas-1')
    expect(readSavedCanvasId()).toBe('canvas-1')
    expect(localStorage.getItem(CURRENT_CANVAS_STORAGE_KEY)).toBe('canvas-1')
  })

  it('returns null and ignores writes when localStorage is unavailable', () => {
    vi.stubGlobal('localStorage', undefined)

    expect(readSavedCanvasId()).toBeNull()
    expect(() => saveCanvasId('canvas-1')).not.toThrow()
  })

  it('swallows storage access errors', () => {
    const throwingStorage = {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    }
    vi.stubGlobal('localStorage', throwingStorage)

    expect(readSavedCanvasId()).toBeNull()
    expect(() => saveCanvasId('canvas-1')).not.toThrow()
  })
})
