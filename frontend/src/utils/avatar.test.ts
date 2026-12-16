import { describe, expect, it } from 'vitest'
import {
  ALLOWED_AVATAR_TYPES,
  MAX_AVATAR_BYTES,
  isAllowedAvatarType,
  validateAvatarFile,
} from './avatar'

function avatarFile(
  overrides: Partial<{ size: number; type: string; name: string }> = {},
) {
  return { size: 1024, type: 'image/png', name: 'avatar.png', ...overrides }
}

describe('isAllowedAvatarType', () => {
  it('accepts supported MIME types', () => {
    for (const type of ALLOWED_AVATAR_TYPES) {
      expect(isAllowedAvatarType({ type, name: 'file' })).toBe(true)
    }
  })

  it('rejects unsupported MIME types even with image-like names', () => {
    expect(isAllowedAvatarType({ type: 'image/gif', name: 'a.png' })).toBe(false)
    expect(isAllowedAvatarType({ type: 'application/pdf', name: 'a.pdf' })).toBe(false)
  })

  it('falls back to file extension when MIME type is empty', () => {
    expect(isAllowedAvatarType({ type: '', name: 'a.JPG' })).toBe(true)
    expect(isAllowedAvatarType({ type: '', name: 'a.jpeg' })).toBe(true)
    expect(isAllowedAvatarType({ type: '', name: 'a.webp' })).toBe(true)
    expect(isAllowedAvatarType({ type: '', name: 'a.gif' })).toBe(false)
    expect(isAllowedAvatarType({ type: '', name: 'a.txt' })).toBe(false)
  })
})

describe('validateAvatarFile', () => {
  it('accepts files within size limit', () => {
    expect(validateAvatarFile(avatarFile())).toEqual({ ok: true })
    expect(validateAvatarFile(avatarFile({ size: MAX_AVATAR_BYTES }))).toEqual({
      ok: true,
    })
  })

  it('rejects files larger than 2MB', () => {
    expect(validateAvatarFile(avatarFile({ size: MAX_AVATAR_BYTES + 1 }))).toEqual({
      ok: false,
      message: '头像大小不能超过 2MB',
    })
  })

  it('rejects unsupported formats', () => {
    expect(validateAvatarFile(avatarFile({ type: 'image/gif', name: 'a.gif' }))).toEqual({
      ok: false,
      message: '仅支持 JPG/PNG/WebP 格式',
    })
  })
})
