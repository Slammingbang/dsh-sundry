// Same-origin JSON calls to dsh-sundry's GitHub overview Host route.

export const HOST_OVERVIEW_ROUTE = '/api/dsh-sundry/github-overview'

/** Resolve an API path against the page base (supports mount prefixes). */
export function resolveApiPath(path, baseUri) {
  const relative = String(path).replace(/^\/+/, '')
  if (typeof baseUri !== 'string' || baseUri === '') return '/' + relative
  try {
    const resolved = new URL(relative, baseUri)
    return resolved.pathname + resolved.search + resolved.hash
  } catch (error) {
    return '/' + relative
  }
}

function apiUrl(path) {
  const base = typeof document !== 'undefined' ? document.baseURI : undefined
  return resolveApiPath(path, base)
}

async function readJson(response) {
  try { return await response.json() } catch (error) { return null }
}

async function timedFetch(path, timeoutMs = 20000) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined
  const timer = controller === undefined ? undefined : setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(apiUrl(path), {
      headers: { accept: 'application/json' },
      cache: 'no-store',
      ...(controller === undefined ? {} : { signal: controller.signal }),
    })
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

/** Fetch the overview list; never throws, always returns the data contract with a short error code. */
export async function fetchOverviewList({ force = false } = {}) {
  let response
  try {
    response = await timedFetch(`${HOST_OVERVIEW_ROUTE}?action=list${force ? '&force=1' : ''}`)
  } catch (error) {
    return { ok: false, error: 'host-unreachable' }
  }
  const body = await readJson(response)
  if (body === null || typeof body !== 'object') return { ok: false, error: 'host-unreachable' }
  if (!response.ok) return { ok: false, error: body.error ?? `HTTP_${response.status}` }
  return body
}

/** Fetch one item's detail; returns `{ ok, item, body, comments, error }`. */
export async function fetchOverviewDetail({ repo, number, type }) {
  const params = new URLSearchParams({
    action: 'detail',
    repo: String(repo ?? ''),
    number: String(number ?? ''),
    type: type === 'pr' ? 'pr' : 'issue',
  })
  let response
  try {
    response = await timedFetch(`${HOST_OVERVIEW_ROUTE}?${params.toString()}`)
  } catch (error) {
    return { ok: false, error: 'host-unreachable' }
  }
  const body = await readJson(response)
  if (body === null || typeof body !== 'object') return { ok: false, error: 'host-unreachable' }
  if (!response.ok) return { ok: false, error: body.error ?? `HTTP_${response.status}` }
  return body
}

/** Fetch gh connectivity for the status line. */
export async function fetchOverviewStatus() {
  try {
    const response = await timedFetch(`${HOST_OVERVIEW_ROUTE}?action=status`, 10000)
    return (await readJson(response)) ?? { ok: false, error: 'host-unreachable' }
  } catch (error) {
    return { ok: false, error: 'host-unreachable' }
  }
}
