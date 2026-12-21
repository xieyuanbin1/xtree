import { useRef, useState, type FormEvent } from 'react'
import { useGraphStore } from '../store/useGraphStore'
import type { BirthCalendar, Gender, Person } from '../types'
import { validateAvatarFile } from '../utils/avatar'
import { getBirthDateError } from '../utils/birthDate'
import DefaultAvatar from '../assets/defaultAvatar'
import AddressMapField from './AddressMapField'
import BirthDateInput from './BirthDateInput'
import Modal from './Modal'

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
  const [birthDate, setBirthDate] = useState('')
  const [birthCalendar, setBirthCalendar] = useState<BirthCalendar>('solar')
  const [birthLeapMonth, setBirthLeapMonth] = useState(false)
  const [address, setAddress] = useState('')
  const [addressLat, setAddressLat] = useState<number | null>(null)
  const [addressLng, setAddressLng] = useState<number | null>(null)
  const [avatarUrl, setAvatarUrl] = useState('')
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const submittingRef = useRef(false)
  const uploadingRef = useRef(false)

  const handleFile = async (file: File | undefined) => {
    if (!file || uploadingRef.current || submittingRef.current) return
    const validation = validateAvatarFile(file)
    if (!validation.ok) {
      setError(validation.message)
      return
    }
    setError(null)
    uploadingRef.current = true
    setUploading(true)
    try {
      const url = await uploadAvatar(file)
      setAvatarUrl(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : '头像上传失败')
    } finally {
      uploadingRef.current = false
      setUploading(false)
    }
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (submittingRef.current) return
    const trimmed = name.trim()
    if (!trimmed) {
      setError('请输入姓名')
      return
    }
    if (uploadingRef.current || uploading) {
      setError('头像上传中，请稍候')
      return
    }
    const birthError = getBirthDateError(birthDate, birthCalendar, birthLeapMonth)
    if (birthError) {
      setError(birthError)
      return
    }
    submittingRef.current = true
    setSubmitting(true)
    setError(null)
    try {
      const person = await createPerson({
        name: trimmed,
        avatarUrl,
        gender,
        genealogyName: '',
        courtesyName: '',
        aliases: '',
        birthDate,
        birthCalendar,
        birthLeapMonth,
        birthDateApprox: false,
        birthTime: '',
        deathDate: '',
        deathCalendar: 'solar',
        deathLeapMonth: false,
        deathDateApprox: false,
        deathTime: '',
        isDeceased: false,
        address,
        addressLat,
        addressLng,
        nativePlace: '',
        birthPlace: '',
        deathPlace: '',
        burialPlace: '',
        rankInFamily: '',
        generationName: '',
        branch: '',
        generationNumber: null,
        occupation: '',
        education: '',
        title: '',
        achievements: '',
        bio: '',
        notes: '',
        phone: '',
        wechat: '',
        email: '',
        tags: [],
        x,
        y,
      })
      onCreated(person)
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建失败')
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  const pending = submitting || uploading

  return (
    <Modal title="添加人物" onClose={onClose} closeDisabled={pending}>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <div className="modal-body">
          <div className="form-field">
            <label className="form-label" htmlFor="create-person-name">
              姓名
            </label>
            <input
              id="create-person-name"
              type="text"
              data-modal-autofocus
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
          <BirthDateInput
            value={birthDate}
            calendar={birthCalendar}
            leapMonth={birthLeapMonth}
            onChange={(next) => {
              setBirthDate(next.birthDate)
              setBirthCalendar(next.birthCalendar)
              setBirthLeapMonth(next.birthLeapMonth)
            }}
          />
          <AddressMapField
            id="create-person-address"
            label="现居住地 / 家庭住址（可选）"
            address={address}
            lat={addressLat}
            lng={addressLng}
            disabled={pending}
            onAddressChange={setAddress}
            onCoordsChange={(lat, lng) => {
              setAddressLat(lat)
              setAddressLng(lng)
            }}
          />
          <div className="form-field">
            <span className="form-label">头像（可选）</span>
            <div className="avatar-editor">
              <div className="avatar-preview">
                {avatarUrl ? <img src={avatarUrl} alt="头像预览" /> : <DefaultAvatar gender={gender} />}
              </div>
              <div className="avatar-actions">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  tabIndex={-1}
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
                  disabled={pending}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploading ? '上传中…' : avatarUrl ? '更换头像' : '选择图片'}
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    className="btn"
                    disabled={pending}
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
          <button type="button" className="btn" onClick={onClose} disabled={pending}>
            取消
          </button>
          <button type="submit" className="btn primary" disabled={pending}>
            {submitting ? '保存中...' : '创建'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
