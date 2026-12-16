import { useRef, useState, type FormEvent } from 'react'
import { useGraphStore } from '../store/useGraphStore'
import type { Gender, Person } from '../types'
import DefaultAvatar from '../assets/defaultAvatar'

const MAX_AVATAR_BYTES = 2 * 1024 * 1024
const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp']

function isAllowedAvatar(file: File): boolean {
  if (file.type) return ALLOWED_AVATAR_TYPES.includes(file.type)
  return /\.(jpe?g|png|webp)$/i.test(file.name)
}

interface Props {
  x: number
  y: number
  onClose: () => void
  onCreated: (person: Person) => void
}

export default function PersonCreateDialog({ x, y, onClose, onCreated }: Props) {
  const createPerson = useGraphStore((s) => s.createPerson)
  const uploadAvatar = useGraphStore((s) => s.uploadAvatar)

  const [name, setName] = useState('')
  const [gender, setGender] = useState<Gender>('unknown')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    if (file.size > MAX_AVATAR_BYTES) {
      setError('头像大小不能超过 2MB')
      return
    }
    if (!isAllowedAvatar(file)) {
      setError('仅支持 JPG/PNG/WebP 格式')
      return
    }
    setError(null)
    setUploading(true)
    try {
      const url = await uploadAvatar(file)
      setAvatarUrl(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : '头像上传失败')
    } finally {
      setUploading(false)
    }
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError('请输入姓名')
      return
    }
    if (uploading) {
      setError('头像上传中，请稍候')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const person = await createPerson({
        name: trimmed,
        avatarUrl,
        gender,
        birthDate: '',
        deathDate: '',
        isDeceased: false,
        address: '',
        occupation: '',
        x,
        y,
      })
      onCreated(person)
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建失败')
      setSubmitting(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose()
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label="添加人物">
        <div className="modal-header">
          <h3>添加人物</h3>
        </div>
        <form onSubmit={(e) => void handleSubmit(e)}>
          <div className="modal-body">
            <div className="form-field">
              <label className="form-label" htmlFor="create-person-name">
                姓名
              </label>
              <input
                id="create-person-name"
                type="text"
                autoFocus
                maxLength={50}
                placeholder="请输入姓名"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="create-person-gender">
                性别
              </label>
              <select
                id="create-person-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender)}
              >
                <option value="male">男</option>
                <option value="female">女</option>
                <option value="unknown">未知</option>
              </select>
            </div>
            <div className="form-field">
              <span className="form-label">头像（可选）</span>
              <div className="avatar-editor">
                <div className="avatar-preview">
                  {avatarUrl ? <img src={avatarUrl} alt="头像预览" /> : <DefaultAvatar />}
                </div>
                <div className="avatar-actions">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="visually-hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      void handleFile(file)
                    }}
                  />
                  <button
                    type="button"
                    className="btn"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {uploading ? '上传中…' : avatarUrl ? '更换头像' : '选择图片'}
                  </button>
                  {avatarUrl && (
                    <button
                      type="button"
                      className="btn"
                      disabled={uploading}
                      onClick={() => setAvatarUrl('')}
                    >
                      移除头像
                    </button>
                  )}
                </div>
              </div>
              <span className="form-hint">支持 JPG / PNG / WebP，不超过 2MB</span>
            </div>
            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose} disabled={submitting}>
              取消
            </button>
            <button type="submit" className="btn primary" disabled={submitting || uploading}>
              {submitting ? '创建中…' : '创建'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
