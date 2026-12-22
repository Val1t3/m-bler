import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface AppShellProps {
  header: ReactNode
  stage: ReactNode
  inspector: ReactNode
  status: ReactNode
  catalog: ReactNode
  inspectorCollapsed?: boolean
}

/**
 * Page layout of the app, following the build-mode screens: header on top, the
 * workspace and the properties panel side by side, then the status bar and the
 * catalog tray at the bottom. The grid itself lives in `.app-shell` (index.css).
 */
export function AppShell({ header, stage, inspector, status, catalog, inspectorCollapsed = false }: AppShellProps) {
  return (
    <div className="app-shell" data-inspector={inspectorCollapsed ? 'collapsed' : 'expanded'}>
      <header className="flex flex-wrap items-center gap-2.5 [grid-area:top]">{header}</header>
      <section aria-label="Workspace" className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-2.5 [grid-area:stage]">
        {stage}
      </section>
      <aside
        aria-label="Properties"
        className={cn('panel min-h-0 overflow-auto pt-3 pb-5 [grid-area:side]', inspectorCollapsed ? 'px-2.5' : 'px-4')}
      >
        {inspector}
      </aside>
      <footer
        aria-label="Status"
        className="flex flex-wrap justify-center gap-1.5 text-[13px] text-muted-foreground [grid-area:status]"
      >
        {status}
      </footer>
      <aside aria-label="Catalog" className="panel grid gap-2 px-3 pt-2.5 pb-3 [grid-area:tray]">
        {catalog}
      </aside>
    </div>
  )
}
