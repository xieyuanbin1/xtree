import type {
  Canvas, CanvasInput, Graph, Person, PersonInput, Relationship, RelationshipInput,
  RelationshipUpdateInput,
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
