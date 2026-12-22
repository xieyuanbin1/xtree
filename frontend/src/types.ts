export type Gender = 'male' | 'female' | 'unknown'
export type ParentType = 'biological' | 'adoptive' | 'step' | 'foster' | 'heir'
export type ParentRole = 'father' | 'mother'
export type RelationType = 'spouse' | 'parent_child'
export type BirthCalendar = 'solar' | 'lunar'
export type EventType = 'migration' | 'marriage' | 'education' | 'career' | 'honor' | 'other'
export type SourceType = 'genealogy' | 'oral' | 'inscription' | 'certificate' | 'archive' | 'other'
export type SourceReliability = 'high' | 'medium' | 'low'
export type MediaType = 'image' | 'document'

export interface Canvas {
  id: string
  name: string
  createdAt: string
  updatedAt: string
}

export interface CanvasInput {
  name: string
}

export interface Person {
  id: string
  canvasId: string
  name: string
  avatarUrl: string | null
  gender: Gender
  genealogyName: string | null
  courtesyName: string | null
  aliases: string | null
  birthDate: string | null
  birthCalendar: BirthCalendar
  birthLeapMonth: boolean
  birthDateApprox: boolean
  birthTime: string | null
  deathDate: string | null
  deathCalendar: BirthCalendar
  deathLeapMonth: boolean
  deathDateApprox: boolean
  deathTime: string | null
  isDeceased: boolean
  address: string | null
  addressLat: number | null
  addressLng: number | null
  nativePlace: string | null
  birthPlace: string | null
  deathPlace: string | null
  burialPlace: string | null
  rankInFamily: string | null
  generationName: string | null
  branch: string | null
  generationNumber: number | null
  occupation: string | null
  education: string | null
  title: string | null
  achievements: string | null
  bio: string | null
  notes: string | null
  phone: string | null
  wechat: string | null
  email: string | null
  tags: string[]
  x: number
  y: number
  createdAt: string
  updatedAt: string
}

export interface Relationship {
  id: string
  canvasId: string
  type: RelationType
  fromPersonId: string
  toPersonId: string
  isDivorced: boolean
  marriageDate: string | null
  divorceDate: string | null
  parentType: ParentType | null
  parentRole: ParentRole | null
  childOrder: number | null
  spouseOrder: number | null
  createdAt: string
  updatedAt: string
}

export interface PersonEvent {
  id: string
  canvasId: string
  personId: string
  type: EventType
  title: string
  eventDate: string | null
  location: string | null
  description: string | null
  createdAt: string
  updatedAt: string
}

export interface PersonEventInput {
  type: EventType
  title: string
  eventDate: string
  location: string
  description: string
}

export interface PersonSource {
  id: string
  canvasId: string
  personId: string
  sourceType: SourceType
  title: string
  provider: string | null
  reliability: SourceReliability
  description: string | null
  createdAt: string
  updatedAt: string
}

export interface PersonSourceInput {
  sourceType: SourceType
  title: string
  provider: string
  reliability: SourceReliability
  description: string
}

export interface PersonMedia {
  id: string
  canvasId: string
  personId: string
  mediaType: MediaType
  title: string | null
  url: string
  fileName: string | null
  mimeType: string | null
  sizeBytes: number
  createdAt: string
  updatedAt: string
}

export interface Graph {
  persons: Person[]
  relationships: Relationship[]
  events?: PersonEvent[]
  sources?: PersonSource[]
  media?: PersonMedia[]
}

export interface PersonInput {
  name: string
  avatarUrl: string
  gender: Gender
  genealogyName: string
  courtesyName: string
  aliases: string
  birthDate: string
  birthCalendar: BirthCalendar
  birthLeapMonth: boolean
  birthDateApprox: boolean
  birthTime: string
  deathDate: string
  deathCalendar: BirthCalendar
  deathLeapMonth: boolean
  deathDateApprox: boolean
  deathTime: string
  isDeceased: boolean
  address: string
  addressLat: number | null
  addressLng: number | null
  nativePlace: string
  birthPlace: string
  deathPlace: string
  burialPlace: string
  rankInFamily: string
  generationName: string
  branch: string
  generationNumber: number | null
  occupation: string
  education: string
  title: string
  achievements: string
  bio: string
  notes: string
  phone: string
  wechat: string
  email: string
  tags: string[]
  x: number
  y: number
}

export interface RelationshipInput {
  type: RelationType
  fromPersonId: string
  toPersonId: string
  isDivorced: boolean
  marriageDate: string
  divorceDate: string
  parentType: string
  parentRole: string
  childOrder: number | null
  spouseOrder: number | null
}

export interface RelationshipUpdateInput {
  isDivorced: boolean
  marriageDate: string
  divorceDate: string
  parentType: string
  parentRole: string
  childOrder: number | null
  spouseOrder: number | null
}

export interface CanvasExport {
  name: string
  persons: Person[]
  relationships: Relationship[]
  events: PersonEvent[]
  sources: PersonSource[]
  media: PersonMedia[]
}

export interface ExportDocument {
  format: string
  version: number
  exportedAt: string
  canvases: CanvasExport[]
}

export interface ImportResult {
  canvases: Canvas[]
  personCount: number
  relationshipCount: number
  eventCount: number
  sourceCount: number
  mediaCount: number
  resourceCount?: number
  missingResourceCount?: number
}
