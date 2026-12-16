/**
 * Host half of dsh-sundry.
 *
 * The collection's features are client-side, except the desktop quick actions:
 * restarting the Electron app needs a Host route, because the Web client has no
 * IPC to the shell's main process.
 */
import { DESKTOP_ROUTE, createDesktopHandler } from './restart.js'

export const name = 'dsh-sundry'

/** Host services this plugin needs before it can apply. */
export const inject = ['webServer']

/** Register the loopback-only desktop route once WebServer is available. */
export function apply(ctx) {
  const handler = createDesktopHandler()
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: DESKTOP_ROUTE,
    auth: 'required',
    handler,
  }), 'dsh-sundry: desktop quick actions route')
}
