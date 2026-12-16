import type {
  Graph, Person, PersonInput, Relationship, RelationshipInput, RelationshipUpdateInput,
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
  getGraph: () => request<Graph>('/graph'),
  createPerson: (input: PersonInput) => request<Person>('/persons', jsonInit('POST', input)),
  updatePerson: (id: string, input: PersonInput) =>
    request<Person>(`/persons/${id}`, jsonInit('PUT', input)),
  updatePosition: (id: string, x: number, y: number) =>
    request<Person>(`/persons/${id}/position`, jsonInit('PATCH', { x, y })),
  deletePerson: (id: string) => request<{ id: string }>(`/persons/${id}`, { method: 'DELETE' }),
  uploadAvatar: async (file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    return request<{ url: string }>('/uploads/avatar', { method: 'POST', body: fd })
  },
  createRelationship: (input: RelationshipInput) =>
    request<Relationship>('/relationships', jsonInit('POST', input)),
  updateRelationship: (id: string, input: RelationshipUpdateInput) =>
    request<Relationship>(`/relationships/${id}`, jsonInit('PATCH', input)),
  deleteRelationship: (id: string) =>
    request<{ id: string }>(`/relationships/${id}`, { method: 'DELETE' }),
}
