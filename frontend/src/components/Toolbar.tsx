import { useReactFlow, useViewport } from '@xyflow/react'
import { useGraphStore } from '../store/useGraphStore'
import CanvasSwitcher from './CanvasSwitcher'
import DataMenu from './DataMenu'

interface Props {
  onAddPerson: (x: number, y: number) => void
}

export default function Toolbar({ onAddPerson }: Props) {
  const { fitView, zoomTo, screenToFlowPosition } = useReactFlow()
  const { zoom } = useViewport()
  const loading = useGraphStore((s) => s.loading)
  const loadError = useGraphStore((s) => s.loadError)
  const disabled = loading || Boolean(loadError)

  const handleAddPerson = () => {
    if (disabled) return
    const center = screenToFlowPosition({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
    })
    let x = center.x
    let y = center.y
    const persons = Object.values(useGraphStore.getState().persons)
    // Cascade away from existing card positions so repeated clicks don't stack.
    while (
      persons.some((p) => Math.abs(p.x - x) <= 20 && Math.abs(p.y - y) <= 20)
    ) {
      x += 24
      y += 24
    }
    onAddPerson(x, y)
  }

  return (
    <header className="toolbar">
      <div className="toolbar-left">
        <h1 className="toolbar-title">人物关系图</h1>
        <CanvasSwitcher />
      </div>
      <div className="toolbar-actions">
        <DataMenu />
        <button
          type="button"
          className="btn primary"
          onClick={handleAddPerson}
          disabled={disabled}
        >
          添加人物
        </button>
        <button
          type="button"
          className="btn"
          disabled={disabled}
          onClick={() => {
            void fitView({ padding: 0.2, duration: 300 })
          }}
        >
          适应画布
        </button>
        <button
          type="button"
          className="btn"
          disabled={disabled}
          onClick={() => {
            void zoomTo(1, { duration: 200 })
          }}
        >
          重置缩放
        </button>
        <span className="zoom-indicator" title="当前缩放比例">
          {Math.round(zoom * 100)}%
        </span>
      </div>
    </header>
  )
}
