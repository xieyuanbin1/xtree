import { useMemo, useRef, useState, type FormEvent } from 'react'
import { useGraphStore } from '../store/useGraphStore'
import type {
  ParentRole,
  ParentType,
  Relationship,
  RelationshipInput,
} from '../types'
import { PARENT_TYPE_OPTIONS, parentRoleLabel } from '../utils/parentType'
import { parseOrderInput, roleForGender, validateSpouseDates } from '../utils/relationship'
import PartialDateInput from './PartialDateInput'
import Modal from './Modal'

type RelKind = 'spouse' | 'divorced' | 'parent_child'
type Direction = 'a-parent' | 'b-parent'

type Props =
  | { mode: 'create'; personAId: string; personBId: string; onClose: () => void }
  | { mode: 'create'; fixedPersonId: string; allowPickTarget: true; onClose: () => void }
  | { mode: 'edit'; relationship: Relationship; onClose: () => void }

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
  const [childOrder, setChildOrder] = useState(editRel?.childOrder?.toString() ?? '')
  const [spouseOrder, setSpouseOrder] = useState(editRel?.spouseOrder?.toString() ?? '')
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
  const submittingRef = useRef(false)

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
    if (next === 'spouse') {
      setDivorceDate('')
    } else if (next === 'parent_child') {
      // Clear spouse dates so stale/invalid hidden values cannot survive a kind switch.
      setMarriageDate('')
      setDivorceDate('')
    }
  }

  const handleDirection = (next: Direction) => {
    setDirection(next)
    const nextParent = next === 'a-parent' ? personA : personB
    setParentRole(roleForGender(nextParent?.gender))
  }

  const handleTargetChange = (nextTarget: string) => {
    setTargetId(nextTarget)
    setKind('spouse')
    setMarriageDate('')
    setDivorceDate('')
    setIsDivorced(false)
    setDirection('a-parent')
    setParentType('biological')
    setChildOrder('')
    setSpouseOrder('')
    const fixedPerson = fixedPersonId ? persons[fixedPersonId] : undefined
    setParentRole(roleForGender(fixedPerson?.gender))
    setError(null)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (submittingRef.current) return
    setError(null)

    let input: RelationshipInput | null = null
    let childOrderValue: number | null = null
    let spouseOrderValue: number | null = null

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
        const order = parseOrderInput(childOrder, '子女排行')
        if (order.error) {
          setError(order.error)
          return
        }
        childOrderValue = order.value
        input = {
          type: 'parent_child',
          fromPersonId: parentIsA ? personA.id : personB.id,
          toPersonId: parentIsA ? personB.id : personA.id,
          isDivorced: false,
          marriageDate: '',
          divorceDate: '',
          parentType,
          parentRole,
          childOrder: order.value,
          spouseOrder: null,
        }
      } else {
        const divorced = kind === 'divorced'
        const dateError = validateSpouseDates(marriageDate, divorceDate, divorced)
        if (dateError) {
          setError(dateError)
          return
        }
        const order = parseOrderInput(spouseOrder, '配偶顺序')
        if (order.error) {
          setError(order.error)
          return
        }
        spouseOrderValue = order.value
        input = {
          type: 'spouse',
          fromPersonId: personA.id,
          toPersonId: personB.id,
          isDivorced: divorced,
          marriageDate,
          divorceDate: divorced ? divorceDate : '',
          parentType: '',
          parentRole: '',
          childOrder: null,
          spouseOrder: order.value,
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
        const order = parseOrderInput(spouseOrder, '配偶顺序')
        if (order.error) {
          setError(order.error)
          return
        }
        spouseOrderValue = order.value
      } else {
        if (!parentRole) {
          setError('请选择父亲/母亲角色')
          return
        }
        const order = parseOrderInput(childOrder, '子女排行')
        if (order.error) {
          setError(order.error)
          return
        }
        childOrderValue = order.value
      }
    }

    submittingRef.current = true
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
            childOrder: null,
            spouseOrder: spouseOrderValue,
          })
        } else {
          await updateRelationship(rel.id, {
            isDivorced: false,
            marriageDate: '',
            divorceDate: '',
            parentType,
            parentRole,
            childOrder: childOrderValue,
            spouseOrder: null,
          })
        }
      }
      props.onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败')
      setSubmitting(false)
    } finally {
      submittingRef.current = false
    }
  }

  const title = props.mode === 'edit' ? '编辑关系' : '添加关系'
  const awaitingTarget = isPick && !targetId

  const spouseFields = (
    <>
      <PartialDateInput
        label="结婚日期"
        value={marriageDate}
        onChange={setMarriageDate}
        hint="可只填年份或年月"
      />
      {(editRel ? isDivorced : kind === 'divorced') && (
        <PartialDateInput
          label="离婚日期"
          value={divorceDate}
          onChange={setDivorceDate}
          hint="可只填年份或年月"
        />
      )}
      <div className="form-field">
        <label className="form-label" htmlFor="relationship-spouse-order">
          配偶顺序（选填）
        </label>
        <input
          id="relationship-spouse-order"
          type="text"
          inputMode="numeric"
          maxLength={3}
          placeholder="如 1 表示第一段婚姻"
          value={spouseOrder}
          onChange={(e) => setSpouseOrder(e.target.value.replace(/\D/g, '').slice(0, 3))}
        />
        <span className="form-hint">多段婚姻时表示先后顺序，1 为第一段</span>
      </div>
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
          {PARENT_TYPE_OPTIONS.map((option) => (
            <label className="radio-option" key={option.value}>
              <input
                type="radio"
                name="parent-type"
                checked={parentType === option.value}
                onChange={() => setParentType(option.value)}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
        <span className="form-hint">可用于重组家庭（继父母）、寄养、承祧/过继等情形</span>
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
      <div className="form-field">
        <label className="form-label" htmlFor="relationship-child-order">
          子女排行（选填）
        </label>
        <input
          id="relationship-child-order"
          type="text"
          inputMode="numeric"
          maxLength={3}
          placeholder="如 1 表示长子/长女"
          value={childOrder}
          onChange={(e) => setChildOrder(e.target.value.replace(/\D/g, '').slice(0, 3))}
        />
        <span className="form-hint">表示该子女在同父母子女中的长幼顺序，1 为最长</span>
      </div>
      {child && parent && !editRel && (
        <div className="rel-direction-note">
          将建立：{parent.name}（{parentRole ? parentRoleLabel(parentType, parentRole) : '角色待选'}）
          → {child.name}（子女）
        </div>
      )}
    </>
  )

  return (
    <Modal
      title={title}
      onClose={props.onClose}
      closeDisabled={submitting}
      className="relationship-dialog"
    >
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
            {submitting ? '保存中...' : props.mode === 'edit' ? '保存' : '创建'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
