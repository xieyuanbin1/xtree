import { useEffect } from 'react'
import Canvas from './components/Canvas'
import Legend from './components/Legend'
import Toolbar from './components/Toolbar'
import { useGraphStore } from './store/useGraphStore'

export default function App() {
  const loadGraph = useGraphStore((s) => s.loadGraph)
  const loading = useGraphStore((s) => s.loading)
  const loadError = useGraphStore((s) => s.loadError)

  useEffect(() => {
    void loadGraph()
  }, [loadGraph])

  return (
    <div className="app">
      <Toolbar />
      <div className="canvas-wrap">
        {loading ? (
          <div className="status-overlay">加载中…</div>
        ) : loadError ? (
          <div className="status-overlay status-error">
            <div>{loadError}</div>
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                void loadGraph()
              }}
            >
              重试
            </button>
          </div>
        ) : (
          <>
            <Canvas />
            <Legend />
          </>
        )}
      </div>
    </div>
  )
}
