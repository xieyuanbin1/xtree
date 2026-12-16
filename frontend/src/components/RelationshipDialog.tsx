import { useMemo, useState, type FormEvent } from 'react'
import { useGraphStore } from '../store/useGraphStore'
import type {
  Gender,
  ParentRole,
  ParentType,
  Relationship,
  RelationshipInput,
} from '../types'
import { comparePartialDates } from '../utils/dates'
import PartialDateInput, { isCompleteValid } from './PartialDateInput'

type RelKind = 'spouse' | 'divorced' | 'parent_child'
type Direction = 'a-parent' | 'b-parent'

type Props =
  | { mode: 'create'; personAId: string; personBId: string; onClose: () => void }
  | { mode: 'create'; fixedPersonId: string; allowPickTarget: true; onClose: () => void }
  | { mode: 'edit'; relationship: Relationship; onClose: () => void }

function roleForGender(gender: Gender | undefined): ParentRole | '' {
  if (gender === 'male') return 'father'
  if (gender === 'female') return 'mother'
  return ''
}

function validateSpouseDates(
  marriageDate: string,
  divorceDate: string,
  divorced: boolean,
): string | null {
  if (!isCompleteValid(marriageDate)) return '结婚日期格式不正确'
  if (divorced && !isCompleteValid(divorceDate)) return '离婚日期格式不正确'
  if (divorced && marriageDate && divorceDate && comparePartialDates(divorceDate, marriageDate) < 0) {
    return '离婚日期不能早于结婚日期'
  }
  return null
}

export default function RelationshipDialog(props: Props) {
  const persons = useGraphStore((s) => s.persons)
  const createRelationship = useGraphStore((s) => s.createRelationship)
  const updateRelationship = useGraphStore((s) => s.updateRelationship)

  const isPick = props.mode === 'create' && 'fixedPersonId' in props
  const fixedPersonId = isPick && 'fixedPersonId' in props ? props.fixedPersonId : null
  const editRel = props.mode === 'edit' ? props.relationship : null

  const [targetId, setTargetId] = useState('')
  const [kind, setKind] = useState<RelKind>(() => {
    if (!editRel) return 'spouse'
    if (editRel.type === 'parent_child') return 'parent_child'
    return editRel.isDivorced ? 'divorced' : 'spouse'
  })
  const [marriageDate, setMarriageDate] = useState(editRel?.marriageDate ?? '')
  const [divorceDate, setDivorceDate] = useState(editRel?.divorceDate ?? '')
  const [isDivorced, setIsDivorced] = useState(editRel?.isDivorced ?? false)
  const [direction, setDirection] = useState<Direction>('a-parent')
  const [parentType, setParentType] = useState<ParentType>(editRel?.parentType ?? 'biological')
  const [parentRole, setParentRole] = useState<ParentRole | ''>(() => {
    if (editRel) {
      if (editRel.type !== 'parent_child') return ''
      return editRel.parentRole ?? roleForGender(persons[editRel.fromPersonId]?.gender)
    }
    if (props.mode !== 'create') return ''
    const initialParentId = 'fixedPersonId' in props ? props.fixedPersonId : props.personAId
    return roleForGender(persons[initialParentId]?.gender)
  })
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  let aId = ''
  let bId = ''
  if (props.mode === 'edit') {
    aId = props.relationship.fromPersonId
    bId = props.relationship.toPersonId
  } else if ('fixedPersonId' in props) {
    aId = props.fixedPersonId
    bId = targetId
  } else {
    aId = props.personAId
    bId = props.personBId
  }
  const personA = aId ? persons[aId] : undefined
  const personB = bId ? persons[bId] : undefined

  const otherPersons = useMemo(
    () =>
      fixedPersonId
        ? Object.values(persons).filter((p) => p.id !== fixedPersonId)
        : [],
    [fixedPersonId, persons],
  )

  const parentIsA = direction === 'a-parent'
  const parent = parentIsA ? personA : personB
  const child = parentIsA ? personB : personA

  const handleKind = (next: RelKind) => {
    setKind(next)
    setError(null)
    if (next === 'spouse') setDivorceDate('')
  }

  const handleDirection = (next: Direction) => {
    setDirection(next)
    const nextParent = next === 'a-parent' ? personA : personB
    setParentRole(roleForGender(nextParent?.gender))
  }

  const handleTargetChange = (nextTarget: string) => {
    setTargetId(nextTarget)
    setDirection('a-parent')
    const fixedPerson = fixedPersonId ? persons[fixedPersonId] : undefined
    setParentRole(roleForGender(fixedPerson?.gender))
    setError(null)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)

    let input: RelationshipInput | null = null

    if (props.mode === 'create') {
      if ('fixedPersonId' in props && !targetId) {
        setError('请选择关联人物')
        return
      }
      if (!personA || !personB) {
        setError('关联人物不存在')
        return
      }
      if (kind === 'parent_child') {
        if (!parentRole) {
          setError('请选择父亲/母亲角色')
          return
        }
        input = {
          type: 'parent_child',
          fromPersonId: parentIsA ? personA.id : personB.id,
          toPersonId: parentIsA ? personB.id : personA.id,
          isDivorced: false,
          marriageDate: '',
          divorceDate: '',
          parentType,
          parentRole,
        }
      } else {
        const divorced = kind === 'divorced'
        const dateError = validateSpouseDates(marriageDate, divorceDate, divorced)
        if (dateError) {
          setError(dateError)
          return
        }
        input = {
          type: 'spouse',
          fromPersonId: personA.id,
          toPersonId: personB.id,
          isDivorced: divorced,
          marriageDate,
          divorceDate: divorced ? divorceDate : '',
          parentType: '',
          parentRole: '',
        }
      }
    } else {
      const rel = props.relationship
      if (rel.type === 'spouse') {
        const dateError = validateSpouseDates(marriageDate, divorceDate, isDivorced)
        if (dateError) {
          setError(dateError)
          return
        }
      } else if (!parentRole) {
        setError('请选择父亲/母亲角色')
        return
      }
    }

    setSubmitting(true)
    try {
      if (input) {
        await createRelationship(input)
      } else if (props.mode === 'edit') {
        const rel = props.relationship
        if (rel.type === 'spouse') {
          await updateRelationship(rel.id, {
            isDivorced,
            marriageDate,
            divorceDate: isDivorced ? divorceDate : '',
            parentType: '',
            parentRole: '',
          })
        } else {
          await updateRelationship(rel.id, {
            isDivorced: false,
            marriageDate: '',
            divorceDate: '',
            parentType,
            parentRole,
          })
        }
      }
      props.onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败')
      setSubmitting(false)
    }
  }

  const title = props.mode === 'edit' ? '编辑关系' : '添加关系'
  const awaitingTarget = isPick && !targetId

  const spouseFields = (
    <>
      <PartialDateInput label="结婚日期" value={marriageDate} onChange={setMarriageDate} />
      {(editRel ? isDivorced : kind === 'divorced') && (
        <PartialDateInput label="离婚日期" value={divorceDate} onChange={setDivorceDate} />
      )}
    </>
  )

  const parentFields = (
    <>
      {editRel ? (
        <div className="rel-direction-note">
          方向：{personA?.name ?? '未知人物'} 是 {personB?.name ?? '未知人物'} 的父母
        </div>
      ) : (
        <div className="form-field">
          <span className="form-label">方向</span>
          <div className="radio-group">
            <label className="radio-option">
              <input
                type="radio"
                name="relationship-direction"
                checked={direction === 'a-parent'}
                onChange={() => handleDirection('a-parent')}
              />
              <span>
                {personA?.name ?? 'A'} 是 {personB?.name ?? 'B'} 的父母
              </span>
            </label>
            <label className="radio-option">
              <input
                type="radio"
                name="relationship-direction"
                checked={direction === 'b-parent'}
                onChange={() => handleDirection('b-parent')}
              />
              <span>
                {personB?.name ?? 'B'} 是 {personA?.name ?? 'A'} 的父母
              </span>
            </label>
          </div>
        </div>
      )}
      <div className="form-field">
        <span className="form-label">关系性质</span>
        <div className="radio-group">
          <label className="radio-option">
            <input
              type="radio"
              name="parent-type"
              checked={parentType === 'biological'}
              onChange={() => setParentType('biological')}
            />
            <span>生父母</span>
          </label>
          <label className="radio-option">
            <input
              type="radio"
              name="parent-type"
              checked={parentType === 'adoptive'}
              onChange={() => setParentType('adoptive')}
            />
            <span>养父母</span>
          </label>
        </div>
      </div>
      <div className="form-field">
        <span className="form-label">角色</span>
        <div className="radio-group">
          <label className="radio-option">
            <input
              type="radio"
              name="parent-role"
              checked={parentRole === 'father'}
              onChange={() => setParentRole('father')}
            />
            <span>父亲</span>
          </label>
          <label className="radio-option">
            <input
              type="radio"
              name="parent-role"
              checked={parentRole === 'mother'}
              onChange={() => setParentRole('mother')}
            />
            <span>母亲</span>
          </label>
        </div>
        {!parentRole && (
          <span className="form-hint">
            {editRel ? '请选择父亲/母亲角色' : '所选父母性别未知，请手动选择父亲/母亲角色'}
          </span>
        )}
      </div>
      {child && parent && !editRel && (
        <div className="rel-direction-note">
          将建立：{parent.name}（{parentRole === 'father' ? '父亲' : parentRole === 'mother' ? '母亲' : '角色待选'}）
          → {child.name}（子女）
        </div>
      )}
    </>
  )

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) props.onClose()
      }}
    >
      <div className="modal relationship-dialog" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-header">
          <h3>{title}</h3>
        </div>
        <form onSubmit={(e) => void handleSubmit(e)}>
          <div className="modal-body">
            {isPick ? (
              <div className="form-field">
                <label className="form-label" htmlFor="relationship-target">
                  关联人物
                </label>
                <select
                  id="relationship-target"
                  value={targetId}
                  onChange={(e) => handleTargetChange(e.target.value)}
                >
                  <option value="">请选择人物</option>
                  {otherPersons.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                {otherPersons.length === 0 && (
                  <span className="form-hint">暂无可关联的其他人物</span>
                )}
              </div>
            ) : (
              <div className="rel-pair">
                <span className="rel-person">{personA?.name ?? '未知人物'}</span>
                <span className="rel-pair-arrow">{editRel?.type === 'parent_child' ? '→' : '↔'}</span>
                <span className="rel-person">{personB?.name ?? '未知人物'}</span>
              </div>
            )}

            {awaitingTarget ? (
              <div className="form-hint">请选择目标人物后设置关系类型与详细属性。</div>
            ) : props.mode === 'edit' ? (
              <>
                {editRel?.type === 'spouse' ? (
                  <>
                    <label className="checkbox-field">
                      <input
                        type="checkbox"
                        checked={isDivorced}
                        onChange={(e) => {
                          setIsDivorced(e.target.checked)
                          if (!e.target.checked) setDivorceDate('')
                        }}
                      />
                      <span>已离异</span>
                    </label>
                    {spouseFields}
                  </>
                ) : (
                  parentFields
                )}
              </>
            ) : (
              <>
                <div className="form-field">
                  <span className="form-label">关系类型</span>
                  <div className="radio-group">
                    <label className="radio-option">
                      <input
                        type="radio"
                        name="relationship-kind"
                        checked={kind === 'spouse'}
                        onChange={() => handleKind('spouse')}
                      />
                      <span>配偶</span>
                    </label>
                    <label className="radio-option">
                      <input
                        type="radio"
                        name="relationship-kind"
                        checked={kind === 'divorced'}
                        onChange={() => handleKind('divorced')}
                      />
                      <span>离异配偶</span>
                    </label>
                    <label className="radio-option">
                      <input
                        type="radio"
                        name="relationship-kind"
                        checked={kind === 'parent_child'}
                        onChange={() => handleKind('parent_child')}
                      />
                      <span>父母子女</span>
                    </label>
                  </div>
                </div>
                {kind === 'parent_child' ? parentFields : spouseFields}
              </>
            )}

            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
          </div>
          <div className="modal-footer">
            <button
              type="button"
              className="btn"
              onClick={props.onClose}
              disabled={submitting}
            >
              取消
            </button>
            <button
              type="submit"
              className="btn primary"
              disabled={submitting || awaitingTarget}
            >
              {submitting ? '提交中…' : props.mode === 'edit' ? '保存' : '创建'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
