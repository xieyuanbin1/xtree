import { useReactFlow, useViewport } from '@xyflow/react'

export default function Toolbar() {
  const { fitView, zoomTo } = useReactFlow()
  const { zoom } = useViewport()

  return (
    <header className="toolbar">
      <h1 className="toolbar-title">人物关系图</h1>
      <div className="toolbar-actions">
        <button
          type="button"
          className="btn"
          onClick={() => {
            void fitView({ padding: 0.2, duration: 300 })
          }}
        >
          适应画布
        </button>
        <button
          type="button"
          className="btn"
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
