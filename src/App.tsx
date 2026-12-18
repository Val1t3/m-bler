import { lazy, Suspense } from 'react'
import { Button } from '@/components/ui/button'
import { Plan2D } from '@/features/plan2d/Plan2D'
import { useLayoutStore } from '@/store/layout-store'

// three.js is heavy: only load it when the 3D view is opened.
const View3D = lazy(() => import('@/features/view3d/View3D').then((m) => ({ default: m.View3D })))

function App() {
  const viewMode = useLayoutStore((s) => s.viewMode)
  const setViewMode = useLayoutStore((s) => s.setViewMode)

  return (
    <main className="flex min-h-screen flex-col items-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">m-bler</h1>
      <div className="flex gap-2">
        <Button variant={viewMode === '2d' ? 'default' : 'outline'} onClick={() => setViewMode('2d')}>
          2D Plan
        </Button>
        <Button variant={viewMode === '3d' ? 'default' : 'outline'} onClick={() => setViewMode('3d')}>
          3D View
        </Button>
      </div>
      {viewMode === '2d' ? (
        <Plan2D />
      ) : (
        <Suspense fallback={<p>Loading 3D view…</p>}>
          <View3D />
        </Suspense>
      )}
    </main>
  )
}

export default App
