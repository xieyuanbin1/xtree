import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useGraphStore } from '../store/useGraphStore'
import type { ExportDocument } from '../types'
import { buildExportFilename } from '../utils/exportFile'
import Modal from './Modal'

const MAX_IMPORT_BYTES = 50 * 1024 * 1024

function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

function errorText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

export default function DataMenu() {
  const canvases = useGraphStore((s) => s.canvases)
  const currentCanvasId = useGraphStore((s) => s.currentCanvasId)
  const loading = useGraphStore((s) => s.loading)
  const loadError = useGraphStore((s) => s.loadError)
  const exportCurrentCanvas = useGraphStore((s) => s.exportCurrentCanvas)
  const exportAllCanvases = useGraphStore((s) => s.exportAllCanvases)
  const importData = useGraphStore((s) => s.importData)
  const showToast = useGraphStore((s) => s.showToast)

  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const busyRef = useRef(false)

  const currentCanvas = canvases.find((c) => c.id === currentCanvasId) ?? null
  const disabled = loading || Boolean(loadError)

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const runExport = async (scope: 'canvas' | 'all') => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setOpen(false)
    try {
      const doc: ExportDocument =
        scope === 'canvas' ? await exportCurrentCanvas() : await exportAllCanvases()
      downloadJson(
        buildExportFilename(scope, currentCanvas?.name),
        doc,
      )
      showToast(scope === 'canvas' ? '已导出当前画布' : '已导出全部画布')
    } catch (err) {
      setError(errorText(err, '导出失败'))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setOpen(false)
    try {
      if (file.size > MAX_IMPORT_BYTES) {
        throw new Error('导入文件过大（最大 50MB）')
      }
      const text = await file.text()
      let parsed: unknown
      try {
        parsed = JSON.parse(text)
      } catch {
        throw new Error('导入文件格式错误，请选择有效的 JSON 导出文件')
      }
      const result = await importData(parsed)
      showToast(
        `已导入 ${result.canvases.length} 个画布（人物 ${result.personCount}，关系 ${result.relationshipCount}）`,
      )
    } catch (err) {
      setError(errorText(err, '导入失败'))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <div className="data-menu" ref={menuRef}>
      <button
        type="button"
        className="btn"
        aria-label="导入导出"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled || busy}
        onClick={() => setOpen((v) => !v)}
      >
        {busy ? '处理中…' : '导入/导出'}
      </button>
      {open && (
        <div className="data-menu-panel" role="menu" aria-label="导入导出菜单">
          <button
            type="button"
            className="data-menu-item"
            role="menuitem"
            disabled={!currentCanvas}
            onClick={() => void runExport('canvas')}
          >
            导出当前画布（JSON）
          </button>
          <button
            type="button"
            className="data-menu-item"
            role="menuitem"
            onClick={() => void runExport('all')}
          >
            导出全部画布（JSON）
          </button>
          <div className="data-menu-sep" role="separator" />
          <button
            type="button"
            className="data-menu-item"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              fileRef.current?.click()
            }}
          >
            导入 JSON 文件…
          </button>
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        aria-label="选择导入的 JSON 文件"
        hidden
        onChange={(e) => void handleFileChange(e)}
      />
      {error && (
        <Modal title="导入/导出失败" onClose={() => setError(null)}>
          <div className="modal-body">
            <p className="confirm-message">{error}</p>
          </div>
          <div className="modal-footer">
            <button
              type="button"
              className="btn primary"
              data-modal-autofocus
              onClick={() => setError(null)}
            >
              关闭
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
