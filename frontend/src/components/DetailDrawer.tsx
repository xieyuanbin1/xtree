import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useReactFlow } from '@xyflow/react'
import { useGraphStore } from '../store/useGraphStore'
import type { Gender, Person, Relationship } from '../types'
import { calcAgeText } from '../utils/dates'
import { formatBirthDateDisplay, formatDeathDateDisplay } from '../utils/lunar'
import { formatLatLng } from '../utils/map'
import { parentRoleLabel, parentTypeOption } from '../utils/parentType'
import DefaultAvatar from '../assets/defaultAvatar'
import ConfirmDialog from './ConfirmDialog'
import MapPickerModal from './MapPickerModal'
import PersonEditForm from './PersonEditForm'
import PersonRecordsSection from './PersonRecordsSection'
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

function displayValue(value: string | null | undefined): string {
  return value && value.trim() ? value : '未填写'
}

function hasValue(value: string | null | undefined): value is string {
  return Boolean(value && value.trim())
}

function maskPhone(value: string): string {
  if (value.length <= 4) return '****'
  if (value.length <= 7) return `${value.slice(0, 1)}****${value.slice(-1)}`
  return `${value.slice(0, 3)}****${value.slice(-4)}`
}

function maskEmail(value: string): string {
  const at = value.indexOf('@')
  if (at <= 0) return '****'
  const local = value.slice(0, at)
  const domain = value.slice(at + 1)
  const maskedLocal = local.length <= 1 ? '*' : `${local.slice(0, 1)}***`
  return `${maskedLocal}@${domain}`
}

function maskWechat(value: string): string {
  if (value.length <= 2) return '*'.repeat(value.length)
  return `${value.slice(0, 1)}${'*'.repeat(Math.max(2, value.length - 2))}${value.slice(-1)}`
}

function formatCalendarDetail(
  date: string | null,
  display: string,
  approx: boolean,
  time: string | null,
): string {
  if (!date) return '未填写'
  let text = display
  if (approx) text += '（约）'
  if (time && time.trim()) text += ` ${time.trim()}`
  return text
}

export default function DetailDrawer() {
  const drawerOpen = useGraphStore((s) => s.drawerOpen)
  const selectedPerson = useGraphStore((s) =>
    s.selectedPersonId ? s.persons[s.selectedPersonId] : undefined,
  )

  if (!drawerOpen || !selectedPerson) return null

  // Remounting per person resets transient edit/view state.
  return <DetailDrawerContent key={selectedPerson.id} person={selectedPerson} />
}

interface DetailDrawerContentProps {
  person: Person
}

function DetailDrawerContent({ person }: DetailDrawerContentProps) {
  const { fitView } = useReactFlow()
  const persons = useGraphStore((s) => s.persons)
  const relationships = useGraphStore((s) => s.relationships)
  const events = useGraphStore((s) => s.events)
  const sources = useGraphStore((s) => s.sources)
  const media = useGraphStore((s) => s.media)

  const selectPerson = useGraphStore((s) => s.selectPerson)
  const closeDrawer = useGraphStore((s) => s.closeDrawer)
  const deletePerson = useGraphStore((s) => s.deletePerson)
  const deleteRelationship = useGraphStore((s) => s.deleteRelationship)
  const showToast = useGraphStore((s) => s.showToast)

  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [relDialog, setRelDialog] = useState<RelDialogState>(null)
  const [relDeleteTarget, setRelDeleteTarget] = useState<Relationship | null>(null)
  const [relDeleting, setRelDeleting] = useState(false)
  const [showContact, setShowContact] = useState(false)
  const [mapOpen, setMapOpen] = useState(false)

  const personId = person.id
  const mountedRef = useRef(true)
  const deletingRef = useRef(false)
  const relDeletingRef = useRef(false)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const relList = useMemo(() => Object.values(relationships), [relationships])

  const relatedCount = useMemo(
    () =>
      relList.filter(
        (r) => r.fromPersonId === personId || r.toPersonId === personId,
      ).length,
    [relList, personId],
  )

  const recordCount = useMemo(() => {
    const eventCount = Object.values(events).filter((e) => e.personId === personId).length
    const sourceCount = Object.values(sources).filter((s) => s.personId === personId).length
    const mediaCount = Object.values(media).filter((m) => m.personId === personId).length
    return eventCount + sourceCount + mediaCount
  }, [events, sources, media, personId])

  const spouseRels = useMemo(() => {
    return relList
      .filter(
        (r) =>
          r.type === 'spouse' &&
          (r.fromPersonId === personId || r.toPersonId === personId),
      )
      .sort((a, b) => {
        if (a.spouseOrder !== b.spouseOrder) {
          if (a.spouseOrder === null) return 1
          if (b.spouseOrder === null) return -1
          return a.spouseOrder - b.spouseOrder
        }
        return a.createdAt.localeCompare(b.createdAt)
      })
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
        label: parentRoleLabel(rel.parentType, rel.parentRole),
      }))
  }, [relList, persons, personId])

  const childRels = useMemo(() => {
    return relList
      .filter((r) => r.type === 'parent_child' && r.fromPersonId === personId)
      .sort((a, b) => {
        if (a.childOrder !== b.childOrder) {
          if (a.childOrder === null) return 1
          if (b.childOrder === null) return -1
          return a.childOrder - b.childOrder
        }
        return a.createdAt.localeCompare(b.createdAt)
      })
      .map((rel) => {
        const child = persons[rel.toPersonId]
        const prefix = parentTypeOption(rel.parentType).prefix
        const suffix =
          child?.gender === 'female' ? '女' : child?.gender === 'male' ? '子' : '子女'
        return {
          rel,
          otherId: rel.toPersonId,
          other: child,
          label: `${prefix}${suffix}`,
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
    setEditing(true)
  }

  const handleSaved = () => {
    if (!mountedRef.current) return
    setEditing(false)
    showToast('已保存')
  }

  const handleDeletePerson = async () => {
    if (deletingRef.current) return
    deletingRef.current = true
    setDeleting(true)
    try {
      await deletePerson(personId)
      if (!mountedRef.current) return
      setConfirmDelete(false)
    } catch (err) {
      if (!mountedRef.current) return
      showToast(err instanceof Error ? err.message : '删除失败')
    } finally {
      if (mountedRef.current) {
        deletingRef.current = false
        setDeleting(false)
      } else {
        deletingRef.current = false
      }
    }
  }

  const handleDeleteRelationship = async () => {
    if (!relDeleteTarget || relDeletingRef.current) return
    const targetRelId = relDeleteTarget.id
    relDeletingRef.current = true
    setRelDeleting(true)
    try {
      await deleteRelationship(targetRelId)
      if (!mountedRef.current) return
      setRelDeleteTarget(null)
    } catch (err) {
      if (!mountedRef.current) return
      showToast(err instanceof Error ? err.message : '删除关系失败')
    } finally {
      if (mountedRef.current) {
        relDeletingRef.current = false
        setRelDeleting(false)
      } else {
        relDeletingRef.current = false
      }
    }
  }

  const relDeleteMessage = (rel: Relationship): string => {
    if (rel.type === 'spouse') return '确定解除该配偶关系？'
    const childName = persons[rel.toPersonId]?.name ?? '子女'
    return `确定解除 ${parentRoleLabel(rel.parentType, rel.parentRole)} 与 ${childName} 的亲子关系？`
  }

  const ageText = calcAgeText(
    person.birthDate,
    person.deathDate,
    person.isDeceased,
    undefined,
    person.birthCalendar,
    person.birthLeapMonth,
    person.deathCalendar,
    person.deathLeapMonth,
  )

  const birthText = formatCalendarDetail(
    person.birthDate,
    formatBirthDateDisplay(person),
    person.birthDateApprox,
    person.birthTime,
  )
  const deathText = formatCalendarDetail(
    person.deathDate,
    formatDeathDateDisplay(
      person.deathDate,
      person.deathCalendar,
      person.deathLeapMonth,
    ),
    person.deathDateApprox,
    person.deathTime,
  )

  const hasNameDetails = hasValue(person.genealogyName) || hasValue(person.courtesyName) || hasValue(person.aliases)
  const hasLineage =
    hasValue(person.rankInFamily) ||
    hasValue(person.generationName) ||
    hasValue(person.branch) ||
    person.generationNumber !== null
  const hasGeography =
    hasValue(person.address) ||
    (person.addressLat !== null && person.addressLng !== null) ||
    hasValue(person.nativePlace) ||
    hasValue(person.birthPlace) ||
    hasValue(person.deathPlace) ||
    hasValue(person.burialPlace)
  const hasCareer =
    hasValue(person.occupation) ||
    hasValue(person.education) ||
    hasValue(person.title) ||
    hasValue(person.achievements) ||
    hasValue(person.bio) ||
    hasValue(person.notes)
  const hasContact =
    hasValue(person.phone) || hasValue(person.wechat) || hasValue(person.email)
  const hasCoords = person.addressLat !== null && person.addressLng !== null

  const deleteLines = [
    `确定删除「${person.name}」吗？`,
    `将同时删除 ${relatedCount} 条相关关系${recordCount > 0 ? `及 ${recordCount} 条事件/来源/附件记录` : ''}，是否继续？`,
  ].join('\n')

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
        {editing ? (
          <PersonEditForm
            person={person}
            onCancel={() => setEditing(false)}
            onSaved={handleSaved}
          />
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
              {person.tags.length > 0 && (
                <div className="detail-tags">
                  {person.tags.map((tag) => (
                    <span className="tag-chip-display" key={tag}>
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <dl className="detail-fields">
              <div className="detail-row">
                <dt>性别</dt>
                <dd>{GENDER_LABEL[person.gender]}</dd>
              </div>
              {hasNameDetails && (
                <>
                  {hasValue(person.genealogyName) && (
                    <div className="detail-row">
                      <dt>谱名 / 名讳</dt>
                      <dd>{person.genealogyName}</dd>
                    </div>
                  )}
                  {hasValue(person.courtesyName) && (
                    <div className="detail-row">
                      <dt>字 / 号</dt>
                      <dd>{person.courtesyName}</dd>
                    </div>
                  )}
                  {hasValue(person.aliases) && (
                    <div className="detail-row">
                      <dt>别名 / 曾用名</dt>
                      <dd>{person.aliases}</dd>
                    </div>
                  )}
                </>
              )}
              <div className="detail-row">
                <dt>出生日期</dt>
                <dd>{birthText}</dd>
              </div>
              <div className="detail-row">
                <dt>死亡日期</dt>
                <dd>{person.isDeceased ? deathText : '—'}</dd>
              </div>
              <div className="detail-row">
                <dt>年龄/享年</dt>
                <dd>{ageText}</dd>
              </div>
              <div className="detail-row">
                <dt>状态</dt>
                <dd>{person.isDeceased ? '已故' : '在世'}</dd>
              </div>
            </dl>

            {hasLineage && (
              <section className="detail-section">
                <h3 className="detail-section-title">排行与世系</h3>
                <dl className="detail-fields">
                  {hasValue(person.rankInFamily) && (
                    <div className="detail-row">
                      <dt>排行</dt>
                      <dd>{person.rankInFamily}</dd>
                    </div>
                  )}
                  {hasValue(person.generationName) && (
                    <div className="detail-row">
                      <dt>字辈</dt>
                      <dd>{person.generationName}</dd>
                    </div>
                  )}
                  {hasValue(person.branch) && (
                    <div className="detail-row">
                      <dt>支系 / 房派</dt>
                      <dd>{person.branch}</dd>
                    </div>
                  )}
                  {person.generationNumber !== null && (
                    <div className="detail-row">
                      <dt>世代 / 世次</dt>
                      <dd>第 {person.generationNumber} 世</dd>
                    </div>
                  )}
                </dl>
              </section>
            )}

            {hasGeography && (
              <section className="detail-section">
                <h3 className="detail-section-title">居住与地理</h3>
                <dl className="detail-fields">
                  {(hasValue(person.address) || hasCoords) && (
                    <div className="detail-row">
                      <dt>现居住地 / 家庭住址</dt>
                      <dd>
                        <div>{displayValue(person.address)}</div>
                        {hasCoords && (
                          <div className="detail-coords">
                            <span>
                              坐标：{formatLatLng(person.addressLat as number, person.addressLng as number)}
                            </span>
                            <button
                              type="button"
                              className="link-btn detail-map-btn"
                              onClick={() => setMapOpen(true)}
                            >
                              查看地图
                            </button>
                          </div>
                        )}
                      </dd>
                    </div>
                  )}
                  {hasValue(person.nativePlace) && (
                    <div className="detail-row">
                      <dt>籍贯 / 祖籍</dt>
                      <dd>{person.nativePlace}</dd>
                    </div>
                  )}
                  {hasValue(person.birthPlace) && (
                    <div className="detail-row">
                      <dt>出生地</dt>
                      <dd>{person.birthPlace}</dd>
                    </div>
                  )}
                  {hasValue(person.deathPlace) && (
                    <div className="detail-row">
                      <dt>死亡地</dt>
                      <dd>{person.deathPlace}</dd>
                    </div>
                  )}
                  {hasValue(person.burialPlace) && (
                    <div className="detail-row">
                      <dt>安葬地 / 墓址</dt>
                      <dd>{person.burialPlace}</dd>
                    </div>
                  )}
                </dl>
              </section>
            )}

            {hasCareer && (
              <section className="detail-section">
                <h3 className="detail-section-title">职业与生平</h3>
                <dl className="detail-fields">
                  {hasValue(person.occupation) && (
                    <div className="detail-row">
                      <dt>工作单位 / 职业</dt>
                      <dd>{person.occupation}</dd>
                    </div>
                  )}
                  {hasValue(person.education) && (
                    <div className="detail-row">
                      <dt>学历</dt>
                      <dd>{person.education}</dd>
                    </div>
                  )}
                  {hasValue(person.title) && (
                    <div className="detail-row">
                      <dt>职务 / 职称</dt>
                      <dd>{person.title}</dd>
                    </div>
                  )}
                </dl>
                {hasValue(person.achievements) && (
                  <div className="detail-text-block">
                    <div className="detail-text-label">主要成就</div>
                    <p>{person.achievements}</p>
                  </div>
                )}
                {hasValue(person.bio) && (
                  <div className="detail-text-block">
                    <div className="detail-text-label">人物简介 / 生平事迹</div>
                    <p>{person.bio}</p>
                  </div>
                )}
                {hasValue(person.notes) && (
                  <div className="detail-text-block">
                    <div className="detail-text-label">备注</div>
                    <p>{person.notes}</p>
                  </div>
                )}
              </section>
            )}

            {hasContact && (
              <section className="detail-section">
                <div className="detail-section-head">
                  <h3 className="detail-section-title">联系方式（隐私）</h3>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setShowContact((prev) => !prev)}
                  >
                    {showContact ? '隐藏' : '显示'}
                  </button>
                </div>
                <div className="privacy-hint">
                  联系方式仅在查看时显示，默认脱敏；本地数据库明文保存，请勿分享给无关人员。
                </div>
                <dl className="detail-fields">
                  {hasValue(person.phone) && (
                    <div className="detail-row">
                      <dt>联系电话</dt>
                      <dd>{showContact ? person.phone : maskPhone(person.phone)}</dd>
                    </div>
                  )}
                  {hasValue(person.wechat) && (
                    <div className="detail-row">
                      <dt>微信</dt>
                      <dd>{showContact ? person.wechat : maskWechat(person.wechat)}</dd>
                    </div>
                  )}
                  {hasValue(person.email) && (
                    <div className="detail-row">
                      <dt>邮箱</dt>
                      <dd>{showContact ? person.email : maskEmail(person.email)}</dd>
                    </div>
                  )}
                </dl>
              </section>
            )}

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
                            {rel.spouseOrder !== null && (
                              <span className="relation-tag order-tag">
                                第 {rel.spouseOrder} 位
                              </span>
                            )}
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
                            {rel.childOrder !== null && (
                              <span className="relation-tag order-tag">
                                排行 {rel.childOrder}
                              </span>
                            )}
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

            <PersonRecordsSection personId={personId} />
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

      {mapOpen && hasCoords && (
        <MapPickerModal
          initialLat={person.addressLat}
          initialLng={person.addressLng}
          address={person.address ?? ''}
          readOnly
          onSelect={() => {}}
          onClose={() => setMapOpen(false)}
        />
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="删除人物"
          message={deleteLines}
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
