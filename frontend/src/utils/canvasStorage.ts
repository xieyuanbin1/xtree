export const CURRENT_CANVAS_STORAGE_KEY = 'xtree.currentCanvasId'

export function readSavedCanvasId(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null
    return localStorage.getItem(CURRENT_CANVAS_STORAGE_KEY) || null
  } catch {
    return null
  }
}

export function saveCanvasId(id: string): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(CURRENT_CANVAS_STORAGE_KEY, id)
  } catch {
    // Ignore storage failures (privacy mode, quota, non-browser environments).
  }
}
