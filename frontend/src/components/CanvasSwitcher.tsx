import { useEffect, useRef, useState } from 'react'
import { useGraphStore } from '../store/useGraphStore'
import CanvasNameDialog from './CanvasNameDialog'
import ConfirmDialog from './ConfirmDialog'

type NameDialogState =
  | { mode: 'create' }
  | { mode: 'rename'; id: string; initialName: string }
  | null

interface DeleteTarget {
  id: string
  name: string
}

export default function CanvasSwitcher() {
  const canvases = useGraphStore((s) => s.canvases)
  const currentCanvasId = useGraphStore((s) => s.currentCanvasId)
  const loading = useGraphStore((s) => s.loading)
  const switchCanvas = useGraphStore((s) => s.switchCanvas)
  const createCanvas = useGraphStore((s) => s.createCanvas)
  const renameCanvas = useGraphStore((s) => s.renameCanvas)
  const deleteCanvas = useGraphStore((s) => s.deleteCanvas)
  const showToast = useGraphStore((s) => s.showToast)

  const currentCanvas = canvases.find((c) => c.id === currentCanvasId) ?? null

  const [nameDialog, setNameDialog] = useState<NameDialogState>(null)
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null)
  const [deleting, setDeleting] = useState(false)
  const deletingRef = useRef(false)

  const selectDisabled = loading || canvases.length === 0
  const deleteDisabled = !currentCanvas || canvases.length <= 1

  // Drop any open dialog/delete state when the active canvas changes.
  useEffect(() => {
    // Resetting local UI state on canvas switch is intentional cross-store sync.
    // oxlint-disable-next-line react/set-state-in-effect
    setNameDialog(null)
    // oxlint-disable-next-line react/set-state-in-effect
    setDeleteTarget(null)
    // oxlint-disable-next-line react/set-state-in-effect
    setDeleting(false)
  }, [currentCanvasId])

  const handleDelete = async () => {
    if (!deleteTarget || deletingRef.current) return
    const id = deleteTarget.id
    deletingRef.current = true
    setDeleting(true)
    try {
      await deleteCanvas(id)
      setDeleteTarget(null)
    } catch (err) {
      setDeleteTarget(null)
      showToast(err instanceof Error && err.message ? err.message : '删除画布失败')
    } finally {
      deletingRef.current = false
      setDeleting(false)
    }
  }

  return (
    <div className="canvas-switcher">
      <select
        className="canvas-select"
        aria-label="切换画布"
        value={currentCanvasId ?? ''}
        onChange={(e) => {
          const id = e.target.value
          if (id) void switchCanvas(id)
        }}
        disabled={selectDisabled}
      >
        {canvases.map((canvas) => (
          <option key={canvas.id} value={canvas.id}>
            {canvas.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="btn"
        aria-label="新建画布"
        onClick={() => setNameDialog({ mode: 'create' })}
      >
        新建
      </button>
      <button
        type="button"
        className="btn"
        aria-label="重命名当前画布"
        disabled={!currentCanvas}
        onClick={() => {
          if (!currentCanvas) return
          setNameDialog({
            mode: 'rename',
            id: currentCanvas.id,
            initialName: currentCanvas.name,
          })
        }}
      >
        重命名
      </button>
      <button
        type="button"
        className="btn"
        aria-label="删除当前画布"
        disabled={deleteDisabled}
        title={canvases.length <= 1 ? '至少保留一个画布' : undefined}
        onClick={() => {
          if (deleteDisabled || !currentCanvas) return
          setDeleteTarget({ id: currentCanvas.id, name: currentCanvas.name })
        }}
      >
        删除
      </button>
      {nameDialog && (
        <CanvasNameDialog
          mode={nameDialog.mode}
          initialName={nameDialog.mode === 'rename' ? nameDialog.initialName : ''}
          onClose={() => setNameDialog(null)}
          onSubmit={async (name) => {
            if (nameDialog.mode === 'rename') {
              await renameCanvas(nameDialog.id, name)
            } else {
              await createCanvas(name)
            }
          }}
        />
      )}
      {deleteTarget && (
        <ConfirmDialog
          title="删除画布"
          message={`确定删除画布「${deleteTarget.name}」吗？\n将同时删除该画布内的全部人物与关系，且不可恢复。`}
          confirmText={deleting ? '删除中…' : '确认'}
          danger
          disabled={deleting}
          onCancel={() => {
            if (!deleting) setDeleteTarget(null)
          }}
          onConfirm={() => {
            if (!deleting) void handleDelete()
          }}
        />
      )}
    </div>
  )
}
