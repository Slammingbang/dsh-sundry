/**
 * Host half of dsh-sundry.
 *
 * The collection's features are client-side, except the desktop quick actions:
 * restarting the Electron app needs a Host route, because the Web client has no
 * IPC to the shell's main process.
 */
import { DESKTOP_ROUTE, createDesktopHandler } from './restart.js'
import { MARKET_HOST_ROUTE, createMarketHandler } from './market-host.js'
import { GITHUB_OVERVIEW_ROUTE, createGithubOverviewHandler } from './github-overview-host.js'
import { COMPAT_ROUTE, createCompatHandler } from './compat-host.js'

export const name = 'dsh-sundry'

/** Host services this plugin needs before it can apply. */
export const inject = ['webServer']

/**
 * Resolve the connection service without declaring it a hard dependency.
 * `ctx.get('connection')` is the current form; older hosts expose `ctx.connection`.
 */
function lookupConnection(ctx) {
  try {
    const found = typeof ctx.get === 'function' ? ctx.get('connection') : undefined
    if (found !== undefined && found !== null) return found
  } catch {
    // Not declared as inject, so the property read itself can throw.
  }
  try {
    return ctx.connection ?? undefined
  } catch {
    return undefined
  }
}

/**
 * Ask the host for its own admission decision on this request.
 * Returns undefined when admitted, 401/403 when rejected, 503 when the check
 * cannot run at all — fail closed, never fall back to letting the request through.
 */
function connectionRejection(request, ctx) {
  const connection = lookupConnection(ctx)
  if (connection === undefined || connection === null) return 503
  const trust = { headers: request.headers }
  if (typeof connection.admit === 'function') {
    try {
      const admission = connection.admit(trust)
      if (admission !== null && typeof admission === 'object') {
        if ('rejection' in admission) return admission.rejection
        if ('peer' in admission) return undefined
      }
      return 503
    } catch {
      return 503
    }
  }
  if (typeof connection.requestRejection !== 'function') return 503
  try {
    return connection.requestRejection(trust) ?? undefined
  } catch {
    return 503
  }
}

/**
 * Wrap a webServer handler with admission. `auth: 'required'` already admits on
 * DSH versions that honour the field and hands the result in as `peer`; only when
 * no peer arrives (older hosts) do we check admission ourselves.
 */
function withAdmission(ctx, handler) {
  return async function admittedHandler(request, response, peer) {
    if (peer === undefined) {
      const rejection = connectionRejection(request, ctx)
      if (rejection !== undefined) {
        response.writeHead(rejection, {
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'no-store',
        })
        response.end(
          rejection === 401 ? 'unauthorized'
            : rejection === 403 ? 'forbidden'
              : 'admission unavailable',
        )
        return
      }
    }
    return handler(request, response, peer)
  }
}

/** Register the loopback-only desktop route once WebServer is available. */
export function apply(ctx) {
  const handler = createDesktopHandler()
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: DESKTOP_ROUTE,
    auth: 'required',
    handler: withAdmission(ctx, handler),
  }), 'dsh-sundry: desktop quick actions route')
  const getManager = () => {
    try {
      return ctx.get?.('pluginManager') ?? ctx.pluginManager ?? ctx.reflect?.get?.('pluginManager')
    } catch (error) {
      return undefined
    }
  }
  const marketHandler = createMarketHandler({ getManager })
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: MARKET_HOST_ROUTE,
    auth: 'required',
    handler: withAdmission(ctx, marketHandler),
  }), 'dsh-sundry: market updater route')
  const githubOverviewHandler = createGithubOverviewHandler()
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: GITHUB_OVERVIEW_ROUTE,
    auth: 'required',
    handler: withAdmission(ctx, githubOverviewHandler),
  }), 'dsh-sundry: github overview route')
  const compatHandler = createCompatHandler()
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: COMPAT_ROUTE,
    auth: 'required',
    handler: withAdmission(ctx, compatHandler),
  }), 'dsh-sundry: compatibility route')
}
