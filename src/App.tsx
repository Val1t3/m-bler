import { Scan } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { Button } from '@/components/ui/button'
import { CatalogTray } from '@/features/catalog/CatalogTray'
import { AppDialogs } from '@/features/dialogs/AppDialogs'
import { InspectorPanel } from '@/features/inspector/InspectorPanel'
import { useKeyboardShortcuts } from '@/features/keyboard/useKeyboardShortcuts'
import { Plan2D } from '@/features/plan2d/Plan2D'
import { AppHeader } from '@/features/shell/AppHeader'
import { AppShell } from '@/features/shell/AppShell'
import { StatusBar } from '@/features/shell/StatusBar'
import { useUiStore } from '@/store/ui-store'

// three.js is heavy: only load it when the 3D view is opened.
const View3D = lazy(() => import('@/features/view3d/View3D').then((m) => ({ default: m.View3D })))

function App() {
  const viewMode = useUiStore((s) => s.viewMode)
  const setViewMode = useUiStore((s) => s.setViewMode)
  const requestFit = useUiStore((s) => s.requestFit)
  const inspectorCollapsed = useUiStore((s) => s.collapsedPanels.inspector)
  useKeyboardShortcuts()

  return (
    <>
      <AppShell
        header={<AppHeader />}
        stage={
          <>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button variant={viewMode === '2d' ? 'default' : 'outline'} onClick={() => setViewMode('2d')}>
                2D Plan
              </Button>
              <Button variant={viewMode === '3d' ? 'default' : 'outline'} onClick={() => setViewMode('3d')}>
                3D View
              </Button>
              <Button variant="outline" title="Recenter the view" onClick={requestFit}>
                <Scan aria-hidden="true" />
                Recenter
              </Button>
              <small className="basis-full text-center text-[13px] text-muted-foreground">
                Wheel: zoom · drag the background: pan · Alt: no snapping
              </small>
            </div>
            <div className="relative min-h-0 overflow-hidden rounded-3xl bg-plan shadow-panel">
              {viewMode !== '3d' && <Plan2D />}
              {viewMode !== '2d' && (
                <Suspense fallback={<p className="p-4">Loading 3D view…</p>}>
                  <View3D />
                </Suspense>
              )}
            </div>
          </>
        }
        inspector={<InspectorPanel />}
        inspectorCollapsed={inspectorCollapsed}
        status={<StatusBar />}
        catalog={<CatalogTray />}
      />
      <AppDialogs />
    </>
  )
}

export default App
