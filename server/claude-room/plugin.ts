import path from 'node:path'
import { runnerImport, type Connect, type Plugin, type ResolvedConfig } from 'vite'
import { RELAY_PATH } from '../../src/lib/relay-path.ts'

type Handler = ReturnType<typeof import('./handler').createHandler>

/**
 * Lets the page ask Claude to build a room from photos, through the Claude CLI of the user. Local
 * servers only (`vite` and `vite preview`).
 * The relay is loaded on the first request and by Vite itself, not with the config: it shares the
 * schemas of src/domain, whose `@/` imports only resolve that way.
 */
export function claudeRoom(): Plugin {
  let handler: Promise<Handler> | undefined

  const load = async ({ resolve, root }: ResolvedConfig): Promise<Handler> => {
    const file = path.resolve(import.meta.dirname, 'handler.ts')
    const { module } = await runnerImport<typeof import('./handler')>(file, { root, configFile: false, resolve: { alias: resolve.alias } })
    return module.createHandler()
  }

  const mount = ({ middlewares, config }: { middlewares: Connect.Server; config: ResolvedConfig }) => {
    middlewares.use(RELAY_PATH, (req, res, next) => {
      handler ??= load(config)
      handler.then((handle) => handle(req, res)).catch(next)
    })
  }

  return { name: 'mobler:claude-room', configureServer: mount, configurePreviewServer: mount }
}
