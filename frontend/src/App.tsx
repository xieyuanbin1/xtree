import { useEffect, useState } from 'react'
import Canvas from './components/Canvas'
import DetailDrawer from './components/DetailDrawer'
import Legend from './components/Legend'
import PersonCreateDialog from './components/PersonCreateDialog'
import RelationshipDialog from './components/RelationshipDialog'
import Toast from './components/Toast'
import Toolbar from './components/Toolbar'
import { useGraphStore } from './store/useGraphStore'

export default function App() {
  const loadGraph = useGraphStore((s) => s.loadGraph)
  const loading = useGraphStore((s) => s.loading)
  const loadError = useGraphStore((s) => s.loadError)
  const selectPerson = useGraphStore((s) => s.selectPerson)

  const [creatingAt, setCreatingAt] = useState<{ x: number; y: number } | null>(null)
  const [connectBetween, setConnectBetween] = useState<{ a: string; b: string } | null>(null)

  useEffect(() => {
    void loadGraph()
  }, [loadGraph])

  return (
    <div className="app">
      <Toolbar onAddPerson={(x, y) => setCreatingAt({ x, y })} />
      <div className="canvas-wrap">
        {loading ? (
          <div className="status-overlay" role="status">
            加载中…
          </div>
        ) : loadError ? (
          <div className="status-overlay status-error" role="alert">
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
            <Canvas
              onPaneDoubleClick={(x, y) => setCreatingAt({ x, y })}
              onConnectPair={(a, b) => setConnectBetween({ a, b })}
            />
            <Legend />
          </>
        )}
      </div>
      <DetailDrawer />
      {connectBetween && (
        <RelationshipDialog
          mode="create"
          personAId={connectBetween.a}
          personBId={connectBetween.b}
          onClose={() => setConnectBetween(null)}
        />
      )}
      {creatingAt && (
        <PersonCreateDialog
          x={creatingAt.x}
          y={creatingAt.y}
          onClose={() => setCreatingAt(null)}
          onCreated={(person) => {
            setCreatingAt(null)
            selectPerson(person.id)
          }}
        />
      )}
      <Toast />
    </div>
  )
}
