import type {
  Canvas, CanvasInput, ExportDocument, Graph, ImportResult, Person, PersonEvent,
  PersonEventInput, PersonInput, PersonMedia, PersonSource, PersonSourceInput,
  Relationship, RelationshipInput, RelationshipUpdateInput,
} from '../types'

const BASE = '/api/v1'

interface Envelope<T> {
  code: number
  message: string
  data: T
}

export class ApiError extends Error {
  code: number
  status: number

  constructor(message: string, code: number, status: number) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(BASE + path, init)
  } catch {
    throw new ApiError('无法连接服务器，请检查后端是否启动', -1, 0)
  }
  let body: Envelope<T>
  try {
    body = await res.json()
  } catch {
    throw new ApiError('服务响应异常', -1, res.status)
  }
  if (!res.ok || body.code !== 0) {
    throw new ApiError(body.message || '请求失败', body.code ?? -1, res.status)
  }
  return body.data
}

async function requestBlob(path: string): Promise<Blob> {
  let res: Response
  try {
    res = await fetch(BASE + path)
  } catch {
    throw new ApiError('无法连接服务器，请检查后端是否启动', -1, 0)
  }
  if (!res.ok) {
    let message = '请求失败'
    let code = -1
    try {
      const body = (await res.json()) as Partial<Envelope<unknown>>
      if (body.message) message = body.message
      if (typeof body.code === 'number') code = body.code
    } catch {
      // Non-JSON error response; keep the default message.
    }
    throw new ApiError(message, code, res.status)
  }
  try {
    return await res.blob()
  } catch {
    throw new ApiError('服务响应异常', -1, res.status)
  }
}

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const api = {
  getCanvases: () => request<Canvas[]>('/canvases'),
  createCanvas: (input: CanvasInput) =>
    request<Canvas>('/canvases', jsonInit('POST', input)),
  renameCanvas: (id: string, input: CanvasInput) =>
    request<Canvas>(`/canvases/${id}`, jsonInit('PATCH', input)),
  deleteCanvas: (id: string) =>
    request<{ id: string }>(`/canvases/${id}`, { method: 'DELETE' }),
  exportCanvas: (canvasId: string) =>
    request<ExportDocument>(`/canvases/${canvasId}/export`),
  exportAll: () => request<ExportDocument>('/export'),
  exportCanvasZip: (canvasId: string) =>
    requestBlob(`/canvases/${canvasId}/export/zip`),
  exportAllZip: () => requestBlob('/export/zip'),
  importData: (doc: unknown) =>
    request<ImportResult>('/import', jsonInit('POST', doc)),
  importZip: (file: File) =>
    request<ImportResult>('/import/zip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/zip' },
      body: file,
    }),

  getGraph: (canvasId: string) => request<Graph>(`/canvases/${canvasId}/graph`),
  createPerson: (canvasId: string, input: PersonInput) =>
    request<Person>(`/canvases/${canvasId}/persons`, jsonInit('POST', input)),
  updatePerson: (canvasId: string, id: string, input: PersonInput) =>
    request<Person>(`/canvases/${canvasId}/persons/${id}`, jsonInit('PUT', input)),
  updatePosition: (canvasId: string, id: string, x: number, y: number) =>
    request<Person>(
      `/canvases/${canvasId}/persons/${id}/position`,
      jsonInit('PATCH', { x, y }),
    ),
  deletePerson: (canvasId: string, id: string) =>
    request<{ id: string }>(`/canvases/${canvasId}/persons/${id}`, { method: 'DELETE' }),
  uploadAvatar: async (file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    return request<{ url: string }>('/uploads/avatar', { method: 'POST', body: fd })
  },

  createEvent: (canvasId: string, personId: string, input: PersonEventInput) =>
    request<PersonEvent>(
      `/canvases/${canvasId}/persons/${personId}/events`,
      jsonInit('POST', input),
    ),
  updateEvent: (canvasId: string, id: string, input: PersonEventInput) =>
    request<PersonEvent>(`/canvases/${canvasId}/events/${id}`, jsonInit('PATCH', input)),
  deleteEvent: (canvasId: string, id: string) =>
    request<{ id: string }>(`/canvases/${canvasId}/events/${id}`, { method: 'DELETE' }),

  createSource: (canvasId: string, personId: string, input: PersonSourceInput) =>
    request<PersonSource>(
      `/canvases/${canvasId}/persons/${personId}/sources`,
      jsonInit('POST', input),
    ),
  updateSource: (canvasId: string, id: string, input: PersonSourceInput) =>
    request<PersonSource>(`/canvases/${canvasId}/sources/${id}`, jsonInit('PATCH', input)),
  deleteSource: (canvasId: string, id: string) =>
    request<{ id: string }>(`/canvases/${canvasId}/sources/${id}`, { method: 'DELETE' }),

  uploadMedia: async (canvasId: string, personId: string, file: File, title = '') => {
    const fd = new FormData()
    fd.append('file', file)
    if (title.trim()) fd.append('title', title.trim())
    return request<PersonMedia>(
      `/canvases/${canvasId}/persons/${personId}/media`,
      { method: 'POST', body: fd },
    )
  },
  updateMedia: (canvasId: string, id: string, title: string) =>
    request<PersonMedia>(`/canvases/${canvasId}/media/${id}`, jsonInit('PATCH', { title })),
  deleteMedia: (canvasId: string, id: string) =>
    request<{ id: string }>(`/canvases/${canvasId}/media/${id}`, { method: 'DELETE' }),

  createRelationship: (canvasId: string, input: RelationshipInput) =>
    request<Relationship>(
      `/canvases/${canvasId}/relationships`,
      jsonInit('POST', input),
    ),
  updateRelationship: (canvasId: string, id: string, input: RelationshipUpdateInput) =>
    request<Relationship>(
      `/canvases/${canvasId}/relationships/${id}`,
      jsonInit('PATCH', input),
    ),
  deleteRelationship: (canvasId: string, id: string) =>
    request<{ id: string }>(`/canvases/${canvasId}/relationships/${id}`, { method: 'DELETE' }),
}
