import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useGraphStore } from '../store/useGraphStore'
import type { BirthCalendar, Gender, Person, PersonInput } from '../types'
import { validateAvatarFile } from '../utils/avatar'
import { getBirthDateError } from '../utils/birthDate'
import DefaultAvatar from '../assets/defaultAvatar'
import AddressMapField from './AddressMapField'
import BirthDateInput from './BirthDateInput'
import TagsInput from './TagsInput'

interface Props {
  person: Person
  onCancel: () => void
  onSaved: () => void
}

interface EditForm {
  name: string
  gender: Gender
  avatarUrl: string
  genealogyName: string
  courtesyName: string
  aliases: string
  rankInFamily: string
  generationName: string
  branch: string
  generationNumber: string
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
}

function formFromPerson(person: Person): EditForm {
  return {
    name: person.name,
    gender: person.gender,
    avatarUrl: person.avatarUrl ?? '',
    genealogyName: person.genealogyName ?? '',
    courtesyName: person.courtesyName ?? '',
    aliases: person.aliases ?? '',
    rankInFamily: person.rankInFamily ?? '',
    generationName: person.generationName ?? '',
    branch: person.branch ?? '',
    generationNumber: person.generationNumber?.toString() ?? '',
    birthDate: person.birthDate ?? '',
    birthCalendar: person.birthCalendar ?? 'solar',
    birthLeapMonth: person.birthLeapMonth ?? false,
    birthDateApprox: person.birthDateApprox ?? false,
    birthTime: person.birthTime ?? '',
    deathDate: person.deathDate ?? '',
    deathCalendar: person.deathCalendar ?? 'solar',
    deathLeapMonth: person.deathLeapMonth ?? false,
    deathDateApprox: person.deathDateApprox ?? false,
    deathTime: person.deathTime ?? '',
    isDeceased: person.isDeceased,
    address: person.address ?? '',
    addressLat: person.addressLat ?? null,
    addressLng: person.addressLng ?? null,
    nativePlace: person.nativePlace ?? '',
    birthPlace: person.birthPlace ?? '',
    deathPlace: person.deathPlace ?? '',
    burialPlace: person.burialPlace ?? '',
    occupation: person.occupation ?? '',
    education: person.education ?? '',
    title: person.title ?? '',
    achievements: person.achievements ?? '',
    bio: person.bio ?? '',
    notes: person.notes ?? '',
    phone: person.phone ?? '',
    wechat: person.wechat ?? '',
    email: person.email ?? '',
    tags: person.tags ?? [],
  }
}

export default function PersonEditForm({ person, onCancel, onSaved }: Props) {
  const updatePerson = useGraphStore((s) => s.updatePerson)
  const uploadAvatar = useGraphStore((s) => s.uploadAvatar)
  const [form, setForm] = useState<EditForm>(() => formFromPerson(person))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const savingRef = useRef(false)
  const uploadingRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const patchForm = (patch: Partial<EditForm>) => {
    setForm((prev) => ({ ...prev, ...patch }))
  }

  const handleFile = async (file: File | undefined) => {
    if (!file || uploadingRef.current || savingRef.current) return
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
      if (!mountedRef.current) return
      patchForm({ avatarUrl: url })
    } catch (err) {
      if (!mountedRef.current) return
      setError(err instanceof Error ? err.message : '头像上传失败')
    } finally {
      if (mountedRef.current) {
        uploadingRef.current = false
        setUploading(false)
      }
    }
  }

  const handleSave = async (event: FormEvent) => {
    event.preventDefault()
    if (savingRef.current || uploadingRef.current || uploading) return
    const name = form.name.trim()
    if (!name) {
      setError('请输入姓名')
      return
    }
    const birthError = getBirthDateError(
      form.birthDate,
      form.birthCalendar,
      form.birthLeapMonth,
      new Date(),
      '出生日期',
    )
    if (birthError) {
      setError(birthError)
      return
    }
    const deathError = getBirthDateError(
      form.deathDate,
      form.deathCalendar,
      form.deathLeapMonth,
      new Date(),
      '死亡日期',
    )
    if (deathError) {
      setError(deathError)
      return
    }
    let generationNumber: number | null = null
    const genRaw = form.generationNumber.trim()
    if (genRaw) {
      if (!/^\d+$/.test(genRaw)) {
        setError('世代/世次应为 1-999 的整数')
        return
      }
      const parsed = Number(genRaw)
      if (parsed < 1 || parsed > 999) {
        setError('世代/世次应为 1-999 的整数')
        return
      }
      generationNumber = parsed
    }
    if ((form.addressLat === null) !== (form.addressLng === null)) {
      setError('请同时设置住址经纬度，或清除坐标')
      return
    }

    const hasDeathDate = form.deathDate.trim() !== ''
    const isDeceased = form.isDeceased || hasDeathDate
    const input: PersonInput = {
      name,
      avatarUrl: form.avatarUrl,
      gender: form.gender,
      genealogyName: form.genealogyName,
      courtesyName: form.courtesyName,
      aliases: form.aliases,
      birthDate: form.birthDate,
      birthCalendar: form.birthCalendar,
      birthLeapMonth: form.birthLeapMonth,
      birthDateApprox: form.birthDate.trim() !== '' && form.birthDateApprox,
      birthTime: form.birthDate.trim() !== '' ? form.birthTime : '',
      deathDate: isDeceased ? form.deathDate : '',
      deathCalendar: isDeceased ? form.deathCalendar : 'solar',
      deathLeapMonth: isDeceased ? form.deathLeapMonth : false,
      deathDateApprox: isDeceased && hasDeathDate && form.deathDateApprox,
      deathTime: isDeceased && hasDeathDate ? form.deathTime : '',
      isDeceased,
      address: form.address,
      addressLat: form.addressLat,
      addressLng: form.addressLng,
      nativePlace: form.nativePlace,
      birthPlace: form.birthPlace,
      deathPlace: form.deathPlace,
      burialPlace: form.burialPlace,
      rankInFamily: form.rankInFamily,
      generationName: form.generationName,
      branch: form.branch,
      generationNumber,
      occupation: form.occupation,
      education: form.education,
      title: form.title,
      achievements: form.achievements,
      bio: form.bio,
      notes: form.notes,
      phone: form.phone,
      wechat: form.wechat,
      email: form.email,
      tags: form.tags,
      x: person.x,
      y: person.y,
    }

    savingRef.current = true
    setSaving(true)
    setError(null)
    try {
      await updatePerson(person.id, input)
      if (!mountedRef.current) return
      onSaved()
    } catch (err) {
      if (!mountedRef.current) return
      setError(err instanceof Error ? err.message : '保存失败')
    } finally {
      if (mountedRef.current) {
        savingRef.current = false
        setSaving(false)
      }
    }
  }

  const deathDateFilled = form.deathDate.trim() !== ''
  const deceased = form.isDeceased || deathDateFilled
  const busy = saving || uploading

  return (
    <form className="drawer-form" onSubmit={(e) => void handleSave(e)}>
      <div className="form-field">
        <span className="form-label">头像</span>
        <div className="avatar-editor">
          <div className="avatar-preview">
            {form.avatarUrl ? (
              <img src={form.avatarUrl} alt="头像预览" />
            ) : (
              <DefaultAvatar gender={form.gender} />
            )}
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
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? '上传中…' : form.avatarUrl ? '更换头像' : '选择图片'}
            </button>
            {form.avatarUrl && (
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => patchForm({ avatarUrl: '' })}
              >
                移除头像
              </button>
            )}
          </div>
        </div>
      </div>

      <section className="form-section">
        <h3 className="form-section-title">基本信息</h3>
        <div className="form-field">
          <label className="form-label" htmlFor="drawer-edit-name">
            姓名
          </label>
          <input
            id="drawer-edit-name"
            type="text"
            maxLength={50}
            value={form.name}
            onChange={(e) => patchForm({ name: e.target.value })}
          />
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="drawer-edit-gender">
            性别
          </label>
          <select
            id="drawer-edit-gender"
            value={form.gender}
            onChange={(e) => patchForm({ gender: e.target.value as Gender })}
          >
            <option value="male">男</option>
            <option value="female">女</option>
            <option value="unknown">未知</option>
          </select>
        </div>
        <div className="form-row">
          <div className="form-field">
            <label className="form-label" htmlFor="drawer-edit-genealogy-name">
              谱名 / 名讳
            </label>
            <input
              id="drawer-edit-genealogy-name"
              type="text"
              maxLength={50}
              value={form.genealogyName}
              onChange={(e) => patchForm({ genealogyName: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="drawer-edit-courtesy-name">
              字 / 号
            </label>
            <input
              id="drawer-edit-courtesy-name"
              type="text"
              maxLength={100}
              value={form.courtesyName}
              onChange={(e) => patchForm({ courtesyName: e.target.value })}
            />
          </div>
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="drawer-edit-aliases">
            别名 / 曾用名 / 小名
          </label>
          <input
            id="drawer-edit-aliases"
            type="text"
            maxLength={200}
            value={form.aliases}
            onChange={(e) => patchForm({ aliases: e.target.value })}
          />
        </div>
      </section>

      <section className="form-section">
        <h3 className="form-section-title">排行与世系</h3>
        <div className="form-row">
          <div className="form-field">
            <label className="form-label" htmlFor="drawer-edit-rank">
              排行
            </label>
            <input
              id="drawer-edit-rank"
              type="text"
              maxLength={50}
              placeholder="如 长子 / 行二"
              value={form.rankInFamily}
              onChange={(e) => patchForm({ rankInFamily: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="drawer-edit-generation-name">
              字辈
            </label>
            <input
              id="drawer-edit-generation-name"
              type="text"
              maxLength={50}
              value={form.generationName}
              onChange={(e) => patchForm({ generationName: e.target.value })}
            />
          </div>
        </div>
        <div className="form-row">
          <div className="form-field">
            <label className="form-label" htmlFor="drawer-edit-branch">
              支系 / 房派
            </label>
            <input
              id="drawer-edit-branch"
              type="text"
              maxLength={100}
              value={form.branch}
              onChange={(e) => patchForm({ branch: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="drawer-edit-generation-number">
              世代 / 世次
            </label>
            <input
              id="drawer-edit-generation-number"
              type="text"
              inputMode="numeric"
              maxLength={3}
              placeholder="如 18"
              value={form.generationNumber}
              onChange={(e) =>
                patchForm({ generationNumber: e.target.value.replace(/\D/g, '').slice(0, 3) })
              }
            />
          </div>
        </div>
      </section>

      <section className="form-section">
        <h3 className="form-section-title">生卒信息</h3>
        <BirthDateInput
          label="出生日期"
          value={form.birthDate}
          calendar={form.birthCalendar}
          leapMonth={form.birthLeapMonth}
          onChange={(next) =>
            patchForm({
              birthDate: next.birthDate,
              birthCalendar: next.birthCalendar,
              birthLeapMonth: next.birthLeapMonth,
            })
          }
        />
        <div className="form-row">
          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={form.birthDateApprox}
              onChange={(e) => patchForm({ birthDateApprox: e.target.checked })}
            />
            <span>出生日期为约数 / 不确定</span>
          </label>
          <div className="form-field">
            <label className="form-label" htmlFor="drawer-edit-birth-time">
              出生时辰（选填）
            </label>
            <input
              id="drawer-edit-birth-time"
              type="text"
              maxLength={20}
              placeholder="如 辰时"
              value={form.birthTime}
              onChange={(e) => patchForm({ birthTime: e.target.value })}
            />
          </div>
        </div>
        <BirthDateInput
          label="死亡日期"
          fieldLabel="死亡日期"
          value={form.deathDate}
          calendar={form.deathCalendar}
          leapMonth={form.deathLeapMonth}
          onChange={(next) => {
            patchForm({
              deathDate: next.birthDate,
              deathCalendar: next.birthCalendar,
              deathLeapMonth: next.birthLeapMonth,
              ...(next.birthDate.trim() !== '' ? { isDeceased: true } : {}),
            })
          }}
        />
        <div className="form-row">
          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={form.deathDateApprox}
              onChange={(e) => patchForm({ deathDateApprox: e.target.checked })}
            />
            <span>死亡日期为约数 / 不确定</span>
          </label>
          <div className="form-field">
            <label className="form-label" htmlFor="drawer-edit-death-time">
              死亡时辰（选填）
            </label>
            <input
              id="drawer-edit-death-time"
              type="text"
              maxLength={20}
              placeholder="如 戌时"
              value={form.deathTime}
              onChange={(e) => patchForm({ deathTime: e.target.value })}
            />
          </div>
        </div>
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={deceased}
            disabled={deathDateFilled}
            onChange={(e) => {
              if (e.target.checked) {
                patchForm({ isDeceased: true })
              } else {
                patchForm({
                  isDeceased: false,
                  deathDate: '',
                  deathCalendar: 'solar',
                  deathLeapMonth: false,
                  deathDateApprox: false,
                  deathTime: '',
                })
              }
            }}
          />
          <span>已故</span>
          {deathDateFilled && (
            <span className="form-hint">已填写死亡日期，自动标记为已故</span>
          )}
        </label>
      </section>

      <section className="form-section">
        <h3 className="form-section-title">居住与地理</h3>
        <AddressMapField
          id="drawer-edit-address"
          label="现居住地 / 家庭住址"
          address={form.address}
          lat={form.addressLat}
          lng={form.addressLng}
          disabled={busy}
          onAddressChange={(value) => patchForm({ address: value })}
          onCoordsChange={(lat, lng) => patchForm({ addressLat: lat, addressLng: lng })}
        />
        <div className="form-row">
          <div className="form-field">
            <label className="form-label" htmlFor="drawer-edit-native-place">
              籍贯 / 祖籍
            </label>
            <input
              id="drawer-edit-native-place"
              type="text"
              maxLength={255}
              value={form.nativePlace}
              onChange={(e) => patchForm({ nativePlace: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="drawer-edit-birth-place">
              出生地
            </label>
            <input
              id="drawer-edit-birth-place"
              type="text"
              maxLength={255}
              value={form.birthPlace}
              onChange={(e) => patchForm({ birthPlace: e.target.value })}
            />
          </div>
        </div>
        <div className="form-row">
          <div className="form-field">
            <label className="form-label" htmlFor="drawer-edit-death-place">
              死亡地
            </label>
            <input
              id="drawer-edit-death-place"
              type="text"
              maxLength={255}
              value={form.deathPlace}
              onChange={(e) => patchForm({ deathPlace: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="drawer-edit-burial-place">
              安葬地 / 墓址
            </label>
            <input
              id="drawer-edit-burial-place"
              type="text"
              maxLength={255}
              value={form.burialPlace}
              onChange={(e) => patchForm({ burialPlace: e.target.value })}
            />
          </div>
        </div>
      </section>

      <section className="form-section">
        <h3 className="form-section-title">职业与生平</h3>
        <div className="form-field">
          <label className="form-label" htmlFor="drawer-edit-occupation">
            工作单位
          </label>
          <input
            id="drawer-edit-occupation"
            type="text"
            maxLength={100}
            value={form.occupation}
            onChange={(e) => patchForm({ occupation: e.target.value })}
          />
        </div>
        <div className="form-row">
          <div className="form-field">
            <label className="form-label" htmlFor="drawer-edit-education">
              学历
            </label>
            <input
              id="drawer-edit-education"
              type="text"
              maxLength={100}
              value={form.education}
              onChange={(e) => patchForm({ education: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="drawer-edit-title">
              职务 / 职称
            </label>
            <input
              id="drawer-edit-title"
              type="text"
              maxLength={100}
              value={form.title}
              onChange={(e) => patchForm({ title: e.target.value })}
            />
          </div>
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="drawer-edit-achievements">
            主要成就
          </label>
          <textarea
            id="drawer-edit-achievements"
            rows={2}
            maxLength={2000}
            value={form.achievements}
            onChange={(e) => patchForm({ achievements: e.target.value })}
          />
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="drawer-edit-bio">
            人物简介 / 生平事迹
          </label>
          <textarea
            id="drawer-edit-bio"
            rows={5}
            maxLength={10000}
            value={form.bio}
            onChange={(e) => patchForm({ bio: e.target.value })}
          />
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="drawer-edit-notes">
            备注
          </label>
          <textarea
            id="drawer-edit-notes"
            rows={3}
            maxLength={5000}
            value={form.notes}
            onChange={(e) => patchForm({ notes: e.target.value })}
          />
        </div>
      </section>

      <section className="form-section">
        <h3 className="form-section-title">联系方式（隐私）</h3>
        <div className="form-row">
          <div className="form-field">
            <label className="form-label" htmlFor="drawer-edit-phone">
              联系电话
            </label>
            <input
              id="drawer-edit-phone"
              type="text"
              maxLength={50}
              value={form.phone}
              onChange={(e) => patchForm({ phone: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="drawer-edit-wechat">
              微信
            </label>
            <input
              id="drawer-edit-wechat"
              type="text"
              maxLength={100}
              value={form.wechat}
              onChange={(e) => patchForm({ wechat: e.target.value })}
            />
          </div>
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="drawer-edit-email">
            邮箱
          </label>
          <input
            id="drawer-edit-email"
            type="text"
            maxLength={100}
            value={form.email}
            onChange={(e) => patchForm({ email: e.target.value })}
          />
        </div>
        <span className="form-hint privacy-hint">
          联系方式以明文保存在本地数据库中，当前应用无登录鉴权，请谨慎填写身份证号等敏感信息。
        </span>
        <TagsInput value={form.tags} onChange={(tags) => patchForm({ tags })} />
      </section>

      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}
      <div className="drawer-form-actions">
        <button type="button" className="btn" onClick={onCancel} disabled={busy}>
          取消
        </button>
        <button type="submit" className="btn primary" disabled={busy}>
          {saving ? '保存中...' : '保存'}
        </button>
      </div>
    </form>
  )
}
