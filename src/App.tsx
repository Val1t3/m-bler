import { Scan } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { Button } from '@/components/ui/button'
import { WithTooltip } from '@/components/WithTooltip'
import { CatalogTray } from '@/features/catalog/CatalogTray'
import { AppDialogs } from '@/features/dialogs/AppDialogs'
import { InspectorPanel } from '@/features/inspector/InspectorPanel'
import { useKeyboardShortcuts } from '@/features/keyboard/useKeyboardShortcuts'
import { Plan2D } from '@/features/plan2d/Plan2D'
import { AppHeader } from '@/features/shell/AppHeader'
import { AppShell } from '@/features/shell/AppShell'
import { PlanHint } from '@/features/shell/PlanHint'
import { StatusBar } from '@/features/shell/StatusBar'
import { ToolBar } from '@/features/shell/ToolBar'
import { ViewErrorBoundary } from '@/features/shell/ViewErrorBoundary'
import { ViewModeSwitch } from '@/features/shell/ViewModeSwitch'
import { cn } from '@/lib/utils'
import { useUiStore } from '@/store/ui-store'

// three.js is heavy: only load it when the 3D view is opened.
const View3D = lazy(() => import('@/features/view3d/View3D').then((m) => ({ default: m.View3D })))

/** The rounded frame that a view fills. */
const VIEW_FRAME = 'relative min-h-0 overflow-hidden rounded-3xl shadow-panel'

function App() {
  const viewMode = useUiStore((s) => s.viewMode)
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
              <ViewModeSwitch />
              <WithTooltip tooltip="Fit the whole room in the view again">
                <Button variant="ghost" className="h-11 rounded-full bg-card shadow-panel" onClick={requestFit}>
                  <Scan aria-hidden="true" />
                  Recenter
                </Button>
              </WithTooltip>
              <ToolBar />
              <PlanHint />
            </div>
            <div
              className={cn(
                'grid min-h-0 gap-2.5 max-[1000px]:h-[72vh]',
                viewMode === 'both' && 'grid-cols-2 max-[1000px]:grid-cols-1 max-[1000px]:grid-rows-2',
              )}
            >
              {viewMode !== '3d' && (
                <div className={cn(VIEW_FRAME, 'bg-plan')}>
                  <Plan2D />
                </div>
              )}
              {viewMode !== '2d' && (
                <div className={cn(VIEW_FRAME, 'bg-linear-to-b from-(--view3d-top) to-(--view3d-bottom)')}>
                  <ViewErrorBoundary fallback={<p className="p-4">The 3D view could not be loaded. Reload the page to try again.</p>}>
                    <Suspense fallback={<p className="p-4">Loading 3D view…</p>}>
                      <View3D />
                    </Suspense>
                  </ViewErrorBoundary>
                </div>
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
