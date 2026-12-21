import type { ParentRole, ParentType } from '../types'

export interface ParentTypeOption {
  value: ParentType
  label: string
  prefix: string
  edgeLabel: string
}

export const PARENT_TYPE_OPTIONS: ParentTypeOption[] = [
  { value: 'biological', label: '生父母', prefix: '生', edgeLabel: '' },
  { value: 'adoptive', label: '养父母', prefix: '养', edgeLabel: '养' },
  { value: 'step', label: '继父母', prefix: '继', edgeLabel: '继' },
  { value: 'foster', label: '寄养父母', prefix: '寄', edgeLabel: '寄' },
  { value: 'heir', label: '嗣父母（承祧/过继）', prefix: '嗣', edgeLabel: '嗣' },
]

export function parentTypeOption(type: string | null | undefined): ParentTypeOption {
  return PARENT_TYPE_OPTIONS.find((o) => o.value === type) ?? PARENT_TYPE_OPTIONS[0]
}

export function parentRoleLabel(
  parentType: string | null | undefined,
  parentRole: string | null | undefined,
): string {
  if (parentType === 'foster') {
    if (parentRole === 'father') return '寄养父'
    if (parentRole === 'mother') return '寄养母'
    return '父母'
  }
  const prefix = parentTypeOption(parentType).prefix
  if (parentRole === 'father') return `${prefix}父`
  if (parentRole === 'mother') return `${prefix}母`
  return '父母'
}

export function parentRoleShort(parentRole: ParentRole | string | null | undefined): string {
  return parentRole === 'father' ? '父亲' : parentRole === 'mother' ? '母亲' : '角色待选'
}
