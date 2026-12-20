export type Gender = 'male' | 'female' | 'unknown'
export type ParentType = 'biological' | 'adoptive'
export type ParentRole = 'father' | 'mother'
export type RelationType = 'spouse' | 'parent_child'
export type BirthCalendar = 'solar' | 'lunar'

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
  birthDate: string | null
  birthCalendar: BirthCalendar
  birthLeapMonth: boolean
  deathDate: string | null
  isDeceased: boolean
  address: string | null
  occupation: string | null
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
  createdAt: string
  updatedAt: string
}

export interface Graph {
  persons: Person[]
  relationships: Relationship[]
}

export interface PersonInput {
  name: string
  avatarUrl: string
  gender: Gender
  birthDate: string
  birthCalendar: BirthCalendar
  birthLeapMonth: boolean
  deathDate: string
  isDeceased: boolean
  address: string
  occupation: string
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
}

export interface RelationshipUpdateInput {
  isDivorced: boolean
  marriageDate: string
  divorceDate: string
  parentType: string
  parentRole: string
}
