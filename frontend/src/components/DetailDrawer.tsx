import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useReactFlow } from '@xyflow/react'
import { useGraphStore } from '../store/useGraphStore'
import type { BirthCalendar, Gender, Person, Relationship } from '../types'
import { calcAgeText, isValidPartialDate } from '../utils/dates'
import { getBirthDateError } from '../utils/birthDate'
import { formatBirthDateDisplay } from '../utils/lunar'
import { isCompleteValid } from '../utils/partialDate'
import { validateAvatarFile } from '../utils/avatar'
import DefaultAvatar from '../assets/defaultAvatar'
import BirthDateInput from './BirthDateInput'
import ConfirmDialog from './ConfirmDialog'
import PartialDateInput from './PartialDateInput'
import RelationshipDialog from './RelationshipDialog'

type RelDialogState =
  | { mode: 'add'; fixedPersonId: string }
  | { mode: 'edit'; relationship: Relationship }
  | null

const GENDER_LABEL: Record<Gender, string> = {
  male: '男',
  female: '女',
  unknown: '未知',
}

const PARENT_ROLE_LABEL: Record<string, string> = {
  'biological:father': '生父',
  'biological:mother': '生母',
  'adoptive:father': '养父',
  'adoptive:mother': '养母',
}

function parentRoleLabel(rel: Relationship): string {
  const key = `${rel.parentType ?? 'biological'}:${rel.parentRole ?? ''}`
  return PARENT_ROLE_LABEL[key] ?? '父母'
}

function childLabel(rel: Relationship, child: Person | undefined): string {
  const prefix = rel.parentType === 'adoptive' ? '养' : '生'
  const suffix = child?.gender === 'female' ? '女' : child?.gender === 'male' ? '子' : '子女'
  return `${prefix}${suffix}`
}

interface EditForm {
  name: string
  gender: Gender
  avatarUrl: string
  birthDate: string
  birthCalendar: BirthCalendar
  birthLeapMonth: boolean
  deathDate: string
  isDeceased: boolean
  address: string
  occupation: string
}

function formFromPerson(person: Person): EditForm {
  return {
    name: person.name,
    gender: person.gender,
    avatarUrl: person.avatarUrl ?? '',
    birthDate: person.birthDate ?? '',
    birthCalendar: person.birthCalendar ?? 'solar',
    birthLeapMonth: person.birthLeapMonth ?? false,
    deathDate: person.deathDate ?? '',
    isDeceased: person.isDeceased,
    address: person.address ?? '',
    occupation: person.occupation ?? '',
  }
}

function displayValue(value: string | null): string {
  return value && value.trim() ? value : '未填写'
}

export default function DetailDrawer() {
  const drawerOpen = useGraphStore((s) => s.drawerOpen)
  const selectedPerson = useGraphStore((s) =>
    s.selectedPersonId ? s.persons[s.selectedPersonId] : undefined,
  )

  if (!drawerOpen || !selectedPerson) return null

  // Remounting per person resets all transient edit state and naturally
  // invalidates in-flight async work from the previous person.
  return <DetailDrawerContent key={selectedPerson.id} person={selectedPerson} />
}

interface DetailDrawerContentProps {
  person: Person
}

function DetailDrawerContent({ person }: DetailDrawerContentProps) {
  const { fitView } = useReactFlow()
  const persons = useGraphStore((s) => s.persons)
  const relationships = useGraphStore((s) => s.relationships)

  const selectPerson = useGraphStore((s) => s.selectPerson)
  const closeDrawer = useGraphStore((s) => s.closeDrawer)
  const updatePerson = useGraphStore((s) => s.updatePerson)
  const deletePerson = useGraphStore((s) => s.deletePerson)
  const deleteRelationship = useGraphStore((s) => s.deleteRelationship)
  const uploadAvatar = useGraphStore((s) => s.uploadAvatar)
  const showToast = useGraphStore((s) => s.showToast)

  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<EditForm | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [relDialog, setRelDialog] = useState<RelDialogState>(null)
  const [relDeleteTarget, setRelDeleteTarget] = useState<Relationship | null>(null)
  const [relDeleting, setRelDeleting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const personId = person.id
  const sessionRef = useRef(0)
  const savingRef = useRef(false)
  const uploadingRef = useRef(false)
  const deletingRef = useRef(false)
  const relDeletingRef = useRef(false)

  // Bump the token on unmount so stale async completions are ignored.
  useEffect(
    () => () => {
      sessionRef.current += 1
    },
    [],
  )

  const beginRequest = () => {
    sessionRef.current += 1
    return sessionRef.current
  }

  const invalidateRequests = () => {
    sessionRef.current += 1
  }

  const isCurrent = (token: number, targetPersonId: string) => {
    if (token !== sessionRef.current) return false
    const state = useGraphStore.getState()
    return state.drawerOpen && state.selectedPersonId === targetPersonId
  }

  const relList = useMemo(() => Object.values(relationships), [relationships])

  const relatedCount = useMemo(
    () =>
      relList.filter(
        (r) => r.fromPersonId === personId || r.toPersonId === personId,
      ).length,
    [relList, personId],
  )

  const spouseRels = useMemo(() => {
    return relList
      .filter(
        (r) =>
          r.type === 'spouse' &&
          (r.fromPersonId === personId || r.toPersonId === personId),
      )
      .map((rel) => {
        const otherId =
          rel.fromPersonId === personId ? rel.toPersonId : rel.fromPersonId
        return { rel, otherId, other: persons[otherId] }
      })
  }, [relList, persons, personId])

  const parentRels = useMemo(() => {
    return relList
      .filter((r) => r.type === 'parent_child' && r.toPersonId === personId)
      .map((rel) => ({
        rel,
        otherId: rel.fromPersonId,
        other: persons[rel.fromPersonId],
        label: parentRoleLabel(rel),
      }))
  }, [relList, persons, personId])

  const childRels = useMemo(() => {
    return relList
      .filter((r) => r.type === 'parent_child' && r.fromPersonId === personId)
      .map((rel) => {
        const child = persons[rel.toPersonId]
        return {
          rel,
          otherId: rel.toPersonId,
          other: child,
          label: childLabel(rel, child),
        }
      })
  }, [relList, persons, personId])

  const focusPerson = useCallback(
    (otherId: string) => {
      if (!persons[otherId]) return
      selectPerson(otherId)
      void fitView({ nodes: [{ id: otherId }], duration: 300, maxZoom: 1.2 })
    },
    [fitView, persons, selectPerson],
  )

  const startEdit = () => {
    invalidateRequests()
    setForm(formFromPerson(person))
    setEditing(true)
    setError(null)
    setUploading(false)
    setSaving(false)
    uploadingRef.current = false
    savingRef.current = false
  }

  const cancelEdit = () => {
    invalidateRequests()
    setEditing(false)
    setForm(null)
    setError(null)
    setUploading(false)
    setSaving(false)
    uploadingRef.current = false
    savingRef.current = false
  }

  const patchForm = (patch: Partial<EditForm>) => {
    setForm((prev) => (prev ? { ...prev, ...patch } : prev))
  }

  const handleFile = async (file: File | undefined) => {
    if (!file || uploadingRef.current || savingRef.current) return
    const validation = validateAvatarFile(file)
    if (!validation.ok) {
      setError(validation.message)
      return
    }
    const targetPersonId = personId
    const token = beginRequest()
    setError(null)
    uploadingRef.current = true
    setUploading(true)
    try {
      const url = await uploadAvatar(file)
      if (!isCurrent(token, targetPersonId)) return
      patchForm({ avatarUrl: url })
    } catch (err) {
      if (!isCurrent(token, targetPersonId)) return
      setError(err instanceof Error ? err.message : '头像上传失败')
    } finally {
      if (isCurrent(token, targetPersonId)) {
        uploadingRef.current = false
        setUploading(false)
      }
    }
  }

  const handleSave = async (event: FormEvent) => {
    event.preventDefault()
    if (savingRef.current || !form) return
    const name = form.name.trim()
    if (!name) {
      setError('请输入姓名')
      return
    }
    const birthError = getBirthDateError(
      form.birthDate,
      form.birthCalendar,
      form.birthLeapMonth,
    )
    if (birthError) {
      setError(birthError)
      return
    }
    if (!isCompleteValid(form.deathDate)) {
      setError('死亡日期格式不正确')
      return
    }
    if (uploadingRef.current || uploading) {
      setError('头像上传中，请稍候')
      return
    }
    const targetPersonId = personId
    const token = beginRequest()
    const isDeceased = form.isDeceased || isValidPartialDate(form.deathDate)
    const deathDate = isDeceased ? form.deathDate : ''
    savingRef.current = true
    setSaving(true)
    setError(null)
    try {
      await updatePerson(targetPersonId, {
        name,
        avatarUrl: form.avatarUrl,
        gender: form.gender,
        birthDate: form.birthDate,
        birthCalendar: form.birthCalendar,
        birthLeapMonth: form.birthLeapMonth,
        deathDate,
        isDeceased,
        address: form.address,
        occupation: form.occupation,
        x: person.x,
        y: person.y,
      })
      if (!isCurrent(token, targetPersonId)) return
      setEditing(false)
      setForm(null)
      showToast('已保存')
    } catch (err) {
      if (!isCurrent(token, targetPersonId)) return
      setError(err instanceof Error ? err.message : '保存失败')
    } finally {
      if (isCurrent(token, targetPersonId)) {
        savingRef.current = false
        setSaving(false)
      }
    }
  }

  const handleDeletePerson = async () => {
    if (deletingRef.current) return
    const targetPersonId = personId
    const token = beginRequest()
    deletingRef.current = true
    setDeleting(true)
    try {
      await deletePerson(targetPersonId)
      if (token !== sessionRef.current) return
      setConfirmDelete(false)
      setDeleting(false)
      deletingRef.current = false
    } catch (err) {
      if (token !== sessionRef.current) return
      setDeleting(false)
      setConfirmDelete(false)
      deletingRef.current = false
      showToast(err instanceof Error ? err.message : '删除失败')
    }
  }

  const handleDeleteRelationship = async () => {
    if (!relDeleteTarget || relDeletingRef.current) return
    const targetRelId = relDeleteTarget.id
    const targetPersonId = personId
    const token = beginRequest()
    relDeletingRef.current = true
    setRelDeleting(true)
    try {
      await deleteRelationship(targetRelId)
      if (!isCurrent(token, targetPersonId)) return
      setRelDeleteTarget(null)
    } catch (err) {
      if (!isCurrent(token, targetPersonId)) return
      showToast(err instanceof Error ? err.message : '删除关系失败')
    } finally {
      if (token === sessionRef.current) {
        relDeletingRef.current = false
        setRelDeleting(false)
        setRelDeleteTarget(null)
      }
    }
  }

  const relDeleteMessage = (rel: Relationship): string => {
    if (rel.type === 'spouse') return '确定解除该配偶关系？'
    const childName = persons[rel.toPersonId]?.name ?? '子女'
    return `确定解除 ${parentRoleLabel(rel)} 与 ${childName} 的亲子关系？`
  }

  const deathDateValid = editing && form ? isValidPartialDate(form.deathDate) : false
  const deceased = editing && form ? form.isDeceased || deathDateValid : person.isDeceased
  const ageText = calcAgeText(
    person.birthDate,
    person.deathDate,
    person.isDeceased,
    undefined,
    person.birthCalendar,
    person.birthLeapMonth,
  )

  return (
    <aside className="drawer" role="complementary" aria-label="人物详情">
      <div className="drawer-header">
        <div className="drawer-title">
          <h2 title={person.name}>{person.name}</h2>
          {person.isDeceased && <span className="badge-deceased">已故</span>}
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label="关闭详情"
          onClick={closeDrawer}
        >
          ×
        </button>
      </div>
      <div className="drawer-body">
        {editing && form ? (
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
                    disabled={uploading || saving}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {uploading ? '上传中…' : form.avatarUrl ? '更换头像' : '选择图片'}
                  </button>
                  {form.avatarUrl && (
                    <button
                      type="button"
                      className="btn"
                      disabled={uploading || saving}
                      onClick={() => patchForm({ avatarUrl: '' })}
                    >
                      移除头像
                    </button>
                  )}
                </div>
              </div>
            </div>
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
            <PartialDateInput
              label="死亡日期"
              value={form.deathDate}
              onChange={(value) => {
                patchForm({
                  deathDate: value,
                  ...(isValidPartialDate(value) ? { isDeceased: true } : {}),
                })
              }}
            />
            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={deceased}
                disabled={deathDateValid}
                onChange={(e) => {
                  if (e.target.checked) {
                    patchForm({ isDeceased: true })
                  } else {
                    patchForm({ isDeceased: false, deathDate: '' })
                  }
                }}
              />
              <span>已故</span>
              {deathDateValid && (
                <span className="form-hint">已填写死亡日期，自动标记为已故</span>
              )}
            </label>
            <div className="form-field">
              <label className="form-label" htmlFor="drawer-edit-address">
                家庭住址
              </label>
              <input
                id="drawer-edit-address"
                type="text"
                maxLength={255}
                value={form.address}
                onChange={(e) => patchForm({ address: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="drawer-edit-occupation">
                工作
              </label>
              <input
                id="drawer-edit-occupation"
                type="text"
                maxLength={100}
                value={form.occupation}
                onChange={(e) => patchForm({ occupation: e.target.value })}
              />
            </div>
            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
            <div className="drawer-form-actions">
              <button type="button" className="btn" onClick={cancelEdit} disabled={saving}>
                取消
              </button>
              <button
                type="submit"
                className="btn primary"
                disabled={saving || uploading}
              >
                {saving ? '保存中...' : '保存'}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="detail-profile">
              <div className="detail-avatar">
                {person.avatarUrl ? (
                  <img src={person.avatarUrl} alt={person.name} />
                ) : (
                  <DefaultAvatar gender={person.gender} />
                )}
              </div>
              <div className="detail-name">{person.name}</div>
              <div className="detail-sub">{GENDER_LABEL[person.gender]} · {ageText}</div>
            </div>

            <dl className="detail-fields">
              <div className="detail-row">
                <dt>性别</dt>
                <dd>{GENDER_LABEL[person.gender]}</dd>
              </div>
              <div className="detail-row">
                <dt>出生日期</dt>
                <dd>{formatBirthDateDisplay(person)}</dd>
              </div>
              <div className="detail-row">
                <dt>死亡日期</dt>
                <dd>{displayValue(person.deathDate)}</dd>
              </div>
              <div className="detail-row">
                <dt>年龄/享年</dt>
                <dd>{ageText}</dd>
              </div>
              <div className="detail-row">
                <dt>状态</dt>
                <dd>{person.isDeceased ? '已故' : '在世'}</dd>
              </div>
              <div className="detail-row">
                <dt>家庭住址</dt>
                <dd>{displayValue(person.address)}</dd>
              </div>
              <div className="detail-row">
                <dt>工作</dt>
                <dd>{displayValue(person.occupation)}</dd>
              </div>
            </dl>

            <section className="detail-section">
              <div className="detail-section-head">
                <h3 className="detail-section-title">关系</h3>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    setRelDialog({ mode: 'add', fixedPersonId: person.id })
                  }
                >
                  添加关系
                </button>
              </div>
              {spouseRels.length === 0 && parentRels.length === 0 && childRels.length === 0 && (
                <div className="detail-empty">暂无关系</div>
              )}
              {spouseRels.length > 0 && (
                <div className="relation-group">
                  <div className="relation-group-title">配偶</div>
                  <ul className="relation-list">
                    {spouseRels.map(({ rel, otherId, other }) => (
                      <li key={rel.id} className="relation-item">
                        <div className="relation-item-body">
                          <div className="relation-main">
                            <button
                              type="button"
                              className="link-btn"
                              onClick={() => focusPerson(otherId)}
                            >
                              {other?.name ?? '未知人物'}
                            </button>
                            <span className={`relation-tag ${rel.isDivorced ? 'divorced' : ''}`}>
                              {rel.isDivorced ? '离异' : '正常'}
                            </span>
                          </div>
                          <div className="relation-dates">
                            <span>结婚：{displayValue(rel.marriageDate)}</span>
                            <span>离婚：{displayValue(rel.divorceDate)}</span>
                          </div>
                        </div>
                        <div className="relation-actions">
                          <button
                            type="button"
                            className="link-btn relation-action"
                            onClick={() => setRelDialog({ mode: 'edit', relationship: rel })}
                          >
                            编辑
                          </button>
                          <button
                            type="button"
                            className="link-btn relation-action danger-link"
                            onClick={() => setRelDeleteTarget(rel)}
                          >
                            删除
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {parentRels.length > 0 && (
                <div className="relation-group">
                  <div className="relation-group-title">父母</div>
                  <ul className="relation-list">
                    {parentRels.map(({ rel, otherId, other, label }) => (
                      <li key={rel.id} className="relation-item">
                        <div className="relation-item-body">
                          <div className="relation-main">
                            <span className="relation-role">{label}</span>
                            <button
                              type="button"
                              className="link-btn"
                              onClick={() => focusPerson(otherId)}
                            >
                              {other?.name ?? '未知人物'}
                            </button>
                          </div>
                        </div>
                        <div className="relation-actions">
                          <button
                            type="button"
                            className="link-btn relation-action"
                            onClick={() => setRelDialog({ mode: 'edit', relationship: rel })}
                          >
                            编辑
                          </button>
                          <button
                            type="button"
                            className="link-btn relation-action danger-link"
                            onClick={() => setRelDeleteTarget(rel)}
                          >
                            删除
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {childRels.length > 0 && (
                <div className="relation-group">
                  <div className="relation-group-title">子女</div>
                  <ul className="relation-list">
                    {childRels.map(({ rel, otherId, other, label }) => (
                      <li key={rel.id} className="relation-item">
                        <div className="relation-item-body">
                          <div className="relation-main">
                            <span className="relation-role">{label}</span>
                            <button
                              type="button"
                              className="link-btn"
                              onClick={() => focusPerson(otherId)}
                            >
                              {other?.name ?? '未知人物'}
                            </button>
                          </div>
                        </div>
                        <div className="relation-actions">
                          <button
                            type="button"
                            className="link-btn relation-action"
                            onClick={() => setRelDialog({ mode: 'edit', relationship: rel })}
                          >
                            编辑
                          </button>
                          <button
                            type="button"
                            className="link-btn relation-action danger-link"
                            onClick={() => setRelDeleteTarget(rel)}
                          >
                            删除
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {!editing && (
        <div className="drawer-footer">
          <button type="button" className="btn" onClick={startEdit}>
            编辑
          </button>
          <button
            type="button"
            className="btn danger"
            onClick={() => setConfirmDelete(true)}
          >
            删除
          </button>
        </div>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="删除人物"
          message={`确定删除「${person.name}」吗？\n将同时删除 ${relatedCount} 条相关关系，是否继续？`}
          confirmText={deleting ? '删除中…' : '确认'}
          danger
          disabled={deleting}
          onCancel={() => {
            if (!deleting) setConfirmDelete(false)
          }}
          onConfirm={() => {
            if (!deleting) void handleDeletePerson()
          }}
        />
      )}

      {relDeleteTarget && (
        <ConfirmDialog
          title="解除关系"
          message={relDeleteMessage(relDeleteTarget)}
          confirmText={relDeleting ? '删除中…' : '确认'}
          danger
          disabled={relDeleting}
          onCancel={() => {
            if (!relDeleting) setRelDeleteTarget(null)
          }}
          onConfirm={() => {
            if (!relDeleting) void handleDeleteRelationship()
          }}
        />
      )}

      {relDialog?.mode === 'add' && (
        <RelationshipDialog
          mode="create"
          fixedPersonId={relDialog.fixedPersonId}
          allowPickTarget
          onClose={() => setRelDialog(null)}
        />
      )}
      {relDialog?.mode === 'edit' && (
        <RelationshipDialog
          mode="edit"
          relationship={relDialog.relationship}
          onClose={() => setRelDialog(null)}
        />
      )}
    </aside>
  )
}
