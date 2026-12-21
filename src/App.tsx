import { lazy, Suspense } from 'react'
import { Button } from '@/components/ui/button'
import { Plan2D } from '@/features/plan2d/Plan2D'
import { AppHeader } from '@/features/shell/AppHeader'
import { AppShell } from '@/features/shell/AppShell'
import { useLayoutStore } from '@/store/layout-store'

// three.js is heavy: only load it when the 3D view is opened.
const View3D = lazy(() => import('@/features/view3d/View3D').then((m) => ({ default: m.View3D })))

function App() {
  const viewMode = useLayoutStore((s) => s.viewMode)
  const setViewMode = useLayoutStore((s) => s.setViewMode)

  return (
    <AppShell
      header={<AppHeader />}
      stage={
        <>
          <div className="flex justify-center gap-2">
            <Button variant={viewMode === '2d' ? 'default' : 'outline'} onClick={() => setViewMode('2d')}>
              2D Plan
            </Button>
            <Button variant={viewMode === '3d' ? 'default' : 'outline'} onClick={() => setViewMode('3d')}>
              3D View
            </Button>
          </div>
          <div className="relative min-h-0 overflow-hidden rounded-3xl bg-plan shadow-panel">
            {viewMode === '2d' ? (
              <Plan2D />
            ) : (
              <Suspense fallback={<p className="p-4">Loading 3D view…</p>}>
                <View3D />
              </Suspense>
            )}
          </div>
        </>
      }
      inspector={<h2 className="text-[15px] text-muted-foreground">Properties</h2>}
      status={null}
      catalog={<h2 className="ml-2 text-[21px]">Catalog</h2>}
    />
  )
}

export default App
