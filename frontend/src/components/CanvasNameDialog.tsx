import { useRef, useState, type FormEvent } from 'react'
import { validateCanvasName } from '../utils/canvasName'
import Modal from './Modal'

interface Props {
  mode: 'create' | 'rename'
  initialName?: string
  onClose: () => void
  onSubmit: (name: string) => Promise<void>
}

export default function CanvasNameDialog({
  mode,
  initialName = '',
  onClose,
  onSubmit,
}: Props) {
  const [name, setName] = useState(initialName)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submittingRef = useRef(false)

  const title = mode === 'create' ? '新建画布' : '重命名画布'

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (submittingRef.current) return
    const validation = validateCanvasName(name)
    if (!validation.ok) {
      setError(validation.error)
      return
    }
    submittingRef.current = true
    setSubmitting(true)
    setError(null)
    try {
      await onSubmit(validation.value)
      onClose()
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : '保存失败')
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <Modal title={title} onClose={onClose} closeDisabled={submitting}>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <div className="modal-body">
          <div className="form-field">
            <label className="form-label" htmlFor="canvas-name-input">
              画布名称
            </label>
            <input
              id="canvas-name-input"
              type="text"
              data-modal-autofocus
              maxLength={50}
              placeholder="请输入画布名称"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                if (error) setError(null)
              }}
            />
          </div>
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
            onClick={onClose}
            disabled={submitting}
          >
            取消
          </button>
          <button type="submit" className="btn primary" disabled={submitting}>
            {submitting ? '保存中...' : '保存'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
