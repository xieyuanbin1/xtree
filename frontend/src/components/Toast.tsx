import { useGraphStore } from '../store/useGraphStore'

export default function Toast() {
  const toast = useGraphStore((s) => s.toast)
  if (!toast) return null
  return (
    <div className="toast" role="status" aria-live="polite">
      {toast}
    </div>
  )
}
