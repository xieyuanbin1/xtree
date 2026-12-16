import Modal from './Modal'

interface Props {
  title: string
  message: string
  confirmText?: string
  danger?: boolean
  disabled?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export default function ConfirmDialog({
  title,
  message,
  confirmText = '确认',
  danger = false,
  disabled = false,
  onConfirm,
  onCancel,
}: Props) {
  return (
    <Modal
      title={title}
      onClose={onCancel}
      closeDisabled={disabled}
      className="confirm-dialog"
    >
      <div className="modal-body">
        <p className="confirm-message">{message}</p>
      </div>
      <div className="modal-footer">
        <button
          type="button"
          className="btn"
          data-modal-autofocus
          disabled={disabled}
          onClick={() => {
            if (!disabled) onCancel()
          }}
        >
          取消
        </button>
        <button
          type="button"
          className={`btn ${danger ? 'danger' : 'primary'}`}
          disabled={disabled}
          onClick={() => {
            if (!disabled) onConfirm()
          }}
        >
          {confirmText}
        </button>
      </div>
    </Modal>
  )
}
