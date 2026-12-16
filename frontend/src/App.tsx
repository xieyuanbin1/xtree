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
  const init = useGraphStore((s) => s.init)
  const loading = useGraphStore((s) => s.loading)
  const loadError = useGraphStore((s) => s.loadError)
  const currentCanvasId = useGraphStore((s) => s.currentCanvasId)
  const selectPerson = useGraphStore((s) => s.selectPerson)

  const [creatingAt, setCreatingAt] = useState<{ x: number; y: number } | null>(null)
  const [connectBetween, setConnectBetween] = useState<{ a: string; b: string } | null>(null)

  useEffect(() => {
    void init()
  }, [init])

  // Close canvas-modal creation/dialog state when the active canvas changes.
  useEffect(() => {
    // Resetting modal state on canvas switch is intentional cross-store sync.
    // oxlint-disable-next-line react/set-state-in-effect
    setCreatingAt(null)
    // oxlint-disable-next-line react/set-state-in-effect
    setConnectBetween(null)
  }, [currentCanvasId])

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
                void init()
              }}
            >
              重试
            </button>
          </div>
        ) : (
          <>
            <Canvas
              key={currentCanvasId ?? 'none'}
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
