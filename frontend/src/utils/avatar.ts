export const MAX_AVATAR_BYTES = 2 * 1024 * 1024
export const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp']

export interface AvatarFileInfo {
  size: number
  type: string
  name: string
}

export interface AvatarFileTypeInfo {
  type: string
  name: string
}

export function isAllowedAvatarType(file: AvatarFileTypeInfo): boolean {
  if (file.type) return ALLOWED_AVATAR_TYPES.includes(file.type)
  return /\.(jpe?g|png|webp)$/i.test(file.name)
}

export type AvatarValidationResult =
  | { ok: true }
  | { ok: false; message: string }

export function validateAvatarFile(file: AvatarFileInfo): AvatarValidationResult {
  if (file.size > MAX_AVATAR_BYTES) {
    return { ok: false, message: '头像大小不能超过 2MB' }
  }
  if (!isAllowedAvatarType(file)) {
    return { ok: false, message: '仅支持 JPG/PNG/WebP 格式' }
  }
  return { ok: true }
}
