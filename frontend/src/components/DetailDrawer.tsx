import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useReactFlow } from '@xyflow/react'
import { useGraphStore } from '../store/useGraphStore'
import type { Gender, Person, Relationship } from '../types'
import { calcAgeText } from '../utils/dates'
import DefaultAvatar from '../assets/defaultAvatar'
import ConfirmDialog from './ConfirmDialog'
import PartialDateInput, { isCompleteValid } from './PartialDateInput'
import RelationshipDialog from './RelationshipDialog'

type RelDialogState =
  | { mode: 'add'; fixedPersonId: string }
  | { mode: 'edit'; relationship: Relationship }
  | null

const MAX_AVATAR_BYTES = 2 * 1024 * 1024
const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp']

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

function isAllowedAvatar(file: File): boolean {
  if (file.type) return ALLOWED_AVATAR_TYPES.includes(file.type)
  return /\.(jpe?g|png|webp)$/i.test(file.name)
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
  const { fitView } = useReactFlow()
  const drawerOpen = useGraphStore((s) => s.drawerOpen)
  const selectedPersonId = useGraphStore((s) => s.selectedPersonId)
  const persons = useGraphStore((s) => s.persons)
  const relationships = useGraphStore((s) => s.relationships)
  const selectedPerson = selectedPersonId ? persons[selectedPersonId] : undefined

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

  // Reset transient UI state whenever the selected person changes or the drawer closes.
  useEffect(() => {
    setEditing(false)
    setForm(null)
    setError(null)
    setConfirmDelete(false)
    setRelDialog(null)
    setRelDeleteTarget(null)
    setRelDeleting(false)
    setUploading(false)
    setSaving(false)
    setDeleting(false)
  }, [selectedPersonId, drawerOpen])

  const relList = useMemo(() => Object.values(relationships), [relationships])

  const relatedCount = useMemo(() => {
    if (!selectedPersonId) return 0
    return relList.filter(
      (r) => r.fromPersonId === selectedPersonId || r.toPersonId === selectedPersonId,
    ).length
  }, [relList, selectedPersonId])

  const spouseRels = useMemo(() => {
    if (!selectedPersonId) return []
    return relList
      .filter(
        (r) =>
          r.type === 'spouse' &&
          (r.fromPersonId === selectedPersonId || r.toPersonId === selectedPersonId),
      )
      .map((rel) => {
        const otherId =
          rel.fromPersonId === selectedPersonId ? rel.toPersonId : rel.fromPersonId
        return { rel, otherId, other: persons[otherId] }
      })
  }, [relList, persons, selectedPersonId])

  const parentRels = useMemo(() => {
    if (!selectedPersonId) return []
    return relList
      .filter((r) => r.type === 'parent_child' && r.toPersonId === selectedPersonId)
      .map((rel) => ({
        rel,
        otherId: rel.fromPersonId,
        other: persons[rel.fromPersonId],
        label: parentRoleLabel(rel),
      }))
  }, [relList, persons, selectedPersonId])

  const childRels = useMemo(() => {
    if (!selectedPersonId) return []
    return relList
      .filter((r) => r.type === 'parent_child' && r.fromPersonId === selectedPersonId)
      .map((rel) => {
        const child = persons[rel.toPersonId]
        return {
          rel,
          otherId: rel.toPersonId,
          other: child,
          label: childLabel(rel, child),
        }
      })
  }, [relList, persons, selectedPersonId])

  const focusPerson = useCallback(
    (otherId: string) => {
      if (!persons[otherId]) return
      selectPerson(otherId)
      void fitView({ nodes: [{ id: otherId }], duration: 300, maxZoom: 1.2 })
    },
    [fitView, persons, selectPerson],
  )

  const startEdit = () => {
    if (!selectedPerson) return
    setForm(formFromPerson(selectedPerson))
    setEditing(true)
    setError(null)
  }

  const cancelEdit = () => {
    setEditing(false)
    setForm(null)
    setError(null)
  }

  const patchForm = (patch: Partial<EditForm>) => {
    setForm((prev) => (prev ? { ...prev, ...patch } : prev))
  }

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
      patchForm({ avatarUrl: url })
    } catch (err) {
      setError(err instanceof Error ? err.message : '头像上传失败')
    } finally {
      setUploading(false)
    }
  }

  const handleSave = async (event: FormEvent) => {
    event.preventDefault()
    if (!selectedPerson || !form) return
    const name = form.name.trim()
    if (!name) {
      setError('请输入姓名')
      return
    }
    if (!isCompleteValid(form.birthDate)) {
      setError('出生日期格式不正确')
      return
    }
    if (!isCompleteValid(form.deathDate)) {
      setError('死亡日期格式不正确')
      return
    }
    if (uploading) {
      setError('头像上传中，请稍候')
      return
    }
    const isDeceased = form.isDeceased || form.deathDate !== ''
    const deathDate = isDeceased ? form.deathDate : ''
    setSaving(true)
    setError(null)
    try {
      await updatePerson(selectedPerson.id, {
        name,
        avatarUrl: form.avatarUrl,
        gender: form.gender,
        birthDate: form.birthDate,
        deathDate,
        isDeceased,
        address: form.address,
        occupation: form.occupation,
        x: selectedPerson.x,
        y: selectedPerson.y,
      })
      setEditing(false)
      setForm(null)
      showToast('已保存')
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const handleDeletePerson = async () => {
    if (!selectedPerson) return
    setDeleting(true)
    try {
      await deletePerson(selectedPerson.id)
      setConfirmDelete(false)
      setDeleting(false)
      closeDrawer()
    } catch (err) {
      setDeleting(false)
      setConfirmDelete(false)
      showToast(err instanceof Error ? err.message : '删除失败')
    }
  }

  const handleDeleteRelationship = async () => {
    if (!relDeleteTarget) return
    setRelDeleting(true)
    try {
      await deleteRelationship(relDeleteTarget.id)
      setRelDeleteTarget(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : '删除关系失败')
    } finally {
      setRelDeleting(false)
      setRelDeleteTarget(null)
    }
  }

  const relDeleteMessage = (rel: Relationship): string => {
    if (rel.type === 'spouse') return '确定解除该配偶关系？'
    const childName = persons[rel.toPersonId]?.name ?? '子女'
    return `确定解除 ${parentRoleLabel(rel)} 与 ${childName} 的亲子关系？`
  }

  if (!drawerOpen || !selectedPerson) return null

  const deceased = editing && form ? form.isDeceased || form.deathDate !== '' : selectedPerson.isDeceased
  const ageText = calcAgeText(
    selectedPerson.birthDate,
    selectedPerson.deathDate,
    selectedPerson.isDeceased,
  )

  return (
    <aside className="drawer" role="complementary" aria-label="人物详情">
      <div className="drawer-header">
        <div className="drawer-title">
          <h2 title={selectedPerson.name}>{selectedPerson.name}</h2>
          {selectedPerson.isDeceased && <span className="badge-deceased">已故</span>}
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
                    <DefaultAvatar />
                  )}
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
                    {uploading ? '上传中…' : form.avatarUrl ? '更换头像' : '选择图片'}
                  </button>
                  {form.avatarUrl && (
                    <button
                      type="button"
                      className="btn"
                      disabled={uploading}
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
            <PartialDateInput
              label="出生日期"
              value={form.birthDate}
              onChange={(value) => patchForm({ birthDate: value })}
            />
            <PartialDateInput
              label="死亡日期"
              value={form.deathDate}
              onChange={(value) => {
                patchForm({
                  deathDate: value,
                  ...(value !== '' ? { isDeceased: true } : {}),
                })
              }}
            />
            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={deceased}
                disabled={form.deathDate !== ''}
                onChange={(e) => {
                  if (e.target.checked) {
                    patchForm({ isDeceased: true })
                  } else {
                    patchForm({ isDeceased: false, deathDate: '' })
                  }
                }}
              />
              <span>已故</span>
              {form.deathDate !== '' && (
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
                {saving ? '保存中…' : '保存'}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="detail-profile">
              <div className="detail-avatar">
                {selectedPerson.avatarUrl ? (
                  <img src={selectedPerson.avatarUrl} alt={selectedPerson.name} />
                ) : (
                  <DefaultAvatar />
                )}
              </div>
              <div className="detail-name">{selectedPerson.name}</div>
              <div className="detail-sub">{GENDER_LABEL[selectedPerson.gender]} · {ageText}</div>
            </div>

            <dl className="detail-fields">
              <div className="detail-row">
                <dt>性别</dt>
                <dd>{GENDER_LABEL[selectedPerson.gender]}</dd>
              </div>
              <div className="detail-row">
                <dt>出生日期</dt>
                <dd>{displayValue(selectedPerson.birthDate)}</dd>
              </div>
              <div className="detail-row">
                <dt>死亡日期</dt>
                <dd>{displayValue(selectedPerson.deathDate)}</dd>
              </div>
              <div className="detail-row">
                <dt>年龄/享年</dt>
                <dd>{ageText}</dd>
              </div>
              <div className="detail-row">
                <dt>状态</dt>
                <dd>{selectedPerson.isDeceased ? '已故' : '在世'}</dd>
              </div>
              <div className="detail-row">
                <dt>家庭住址</dt>
                <dd>{displayValue(selectedPerson.address)}</dd>
              </div>
              <div className="detail-row">
                <dt>工作</dt>
                <dd>{displayValue(selectedPerson.occupation)}</dd>
              </div>
            </dl>

            <section className="detail-section">
              <div className="detail-section-head">
                <h3 className="detail-section-title">关系</h3>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    setRelDialog({ mode: 'add', fixedPersonId: selectedPerson.id })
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
          message={`确定删除「${selectedPerson.name}」吗？\n将同时删除 ${relatedCount} 条相关关系，是否继续？`}
          confirmText={deleting ? '删除中…' : '确认'}
          danger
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
