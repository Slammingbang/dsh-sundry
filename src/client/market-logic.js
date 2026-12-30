// Client-side API layer + pure helpers for the plugin updater.
//
// Primary route: dsh-sundry's own Host route (`/api/dsh-sundry/market-updates`)
// which checks npm/GitHub and updates through DSH's PluginManager.
// Fallback: dshmarket's public update API v1, used only when the Host route
// reports that npm and GitHub are both unreachable (or the Host route itself is
// unavailable, e.g. an older Host half).

export const MARKET_API_BASE = '/dsh-market/api/v1'
export const HOST_MARKET_ROUTE = '/api/dsh-sundry/market-updates'

const CHECK_CACHE_TTL_MS = 5 * 60 * 1000
let checkCache = null
let checkCacheAt = 0
let checkInflight = null

function bootVersion() {
  try {
    return globalThis.__DSH_BOOT__?.release?.version ?? ''
  } catch {
    return ''
  }
}

/** Drop the cached update check after an update changed installed versions. */
export function invalidateMarketCheckCache() {
  checkCache = null
  checkCacheAt = 0
}

/** Resolve an API path against the page base (supports mount prefixes). */
export function resolveApiPath(path, baseUri) {
  const relative = String(path).replace(/^\/+/, '')
  if (typeof baseUri !== 'string' || baseUri === '') return '/' + relative
  try {
    const resolved = new URL(relative, baseUri)
    // Keep the query string: Host routes carry ?action=...&lang=... there.
    return resolved.pathname + resolved.search + resolved.hash
  } catch (error) {
    return '/' + relative
  }
}

/** The official optional bundles of the desktop app are managed in-process; the market cannot remove or update them. */
export function isDesktopManaged(name, caps) {
  return caps?.runtime === 'desktop' && typeof name === 'string' && name.startsWith('@deepseek-ai/')
}

/** The market cannot update itself on a host that blocks self re-add. */
export function isMarketSelf(name) {
  return name === 'dshmarket'
}

/**
 * Split the updatable packages from dshmarket's `updates/summary` into the ones
 * the market can update and the ones only the desktop app / the market itself can handle.
 * @returns {{ targets: object[], managed: object[] }}
 */
export function classifyUpdates(packages, caps) {
  const targets = []
  const managed = []
  for (const pkg of Array.isArray(packages) ? packages : []) {
    if (pkg === null || typeof pkg !== 'object' || typeof pkg.name !== 'string' || pkg.name === '') continue
    if (isMarketSelf(pkg.name)) managed.push({ ...pkg, managedKind: 'self' })
    else if (isDesktopManaged(pkg.name, caps)) managed.push({ ...pkg, managedKind: 'official' })
    else targets.push({ ...pkg })
  }
  return { targets, managed }
}

/** Operation states that end polling. */
export const TERMINAL_STATES = new Set(['succeeded', 'failed', 'cancelled', 'rolled-back'])

/**
 * Extract the operation id from a response body. Market v1 wraps the record in
 * `operation`; dsh-sundry's Host returns a top-level `operationId`.
 */
export function operationIdOf(body) {
  if (body === null || typeof body !== 'object') return null
  const id = body.operation?.operationId ?? body.operationId
  return typeof id === 'string' && id !== '' ? id : null
}

/** Extract a normalized failure from a non-2xx response body. */
export function failureOfBody(body, status) {
  const code = body?.failure?.code ?? body?.failureCode ?? body?.code ?? (status ? 'HTTP_' + status : 'UPDATE_FAILED')
  const message = body?.failure?.message ?? body?.error ?? body?.message ?? ''
  return { code: String(code), message: String(message ?? '') }
}

/** Normalize a finished operation record into what the UI needs. */
export function resultOfOperation(operation, fallbackVersion) {
  const state = operation?.state
  if (state === 'succeeded') {
    const outcome = operation?.outcome ?? {}
    return {
      state: 'succeeded',
      installedVersion: operation?.installedVersion || fallbackVersion || '',
      restartRequired: outcome.restartRequired === true,
      refreshRequired: outcome.refreshRequired === true,
    }
  }
  const failure = operation?.failure ?? {}
  const code = failure.code ?? (state === 'rolled-back' ? 'ROLLED_BACK' : state === 'cancelled' ? 'CANCELLED' : 'UPDATE_FAILED')
  return { state: state || 'failed', code: String(code), message: String(failure.message ?? '') }
}

/** Translation key for a stable failure code, or null when unknown. */
export function failureHintKey(code) {
  return FAILURE_HINTS[code] ?? null
}

export const FAILURE_HINTS = {
  'not-removable': 'marketErrManaged',
  'management-required': 'marketErrProfileManaged',
  'market-self-update': 'marketErrSelf',
  'already-installed': 'marketErrAlreadyInstalled',
  'stop-profile': 'marketErrStopProfile',
  'bundle-in-use': 'marketErrInUse',
  'RELEASE_TOO_FRESH': 'marketErrTooFresh',
  'VERSION_UNCHANGED': 'marketErrUnchanged',
  'RESOLVED_VERSION_MISMATCH': 'marketErrMismatch',
  'DOWNGRADE_DETECTED': 'marketErrDowngrade',
  'AGENTS_RUNNING': 'marketErrAgents',
  'OPERATION_BUSY': 'marketErrBusy',
  'UPDATE_TIMEOUT': 'marketErrTimeout',
  'UPDATE_FORBIDDEN': 'marketErrForbidden',
  'UPDATE_REJECTED': 'marketErrRejected',
  'incompatible-version': 'marketErrIncompatible',
  'invalid-spec': 'marketErrRejected',
  'unexpected-package': 'marketErrUnexpected',
  'not-bundle': 'marketErrNotBundle',
  'unsupported-platform': 'marketErrIncompatible',
  'operation-error': 'marketErrFailed',
  'UPDATE_FAILED': 'marketErrFailed',
  'FETCH_FAILED': 'marketErrFailed',
  'OPERATION_LOST': 'marketErrFailed',
  'ROLLED_BACK': 'marketErrFailed',
  'CANCELLED': 'marketErrFailed',
}

/** Replace `{name}` placeholders in a translated template. */
export function format(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (whole, key) => (
    vars && Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : whole
  ))
}

// ---------------------------------------------------------------------------
// Fetch helpers
// ---------------------------------------------------------------------------

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function apiUrl(path) {
  const base = typeof document !== 'undefined' ? document.baseURI : undefined
  return resolveApiPath(path, base)
}

/** Same-origin JSON fetch with an abort timeout. */
async function timedFetch(path, init, timeoutMs = 90000) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined
  const timer = controller === undefined ? undefined : setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(apiUrl(path), { ...(init ?? {}), ...(controller === undefined ? {} : { signal: controller.signal }) })
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

async function readJson(response) {
  try { return await response.json() } catch (error) { return null }
}

function marketError(code, status, message) {
  return { code, status, message: String(message ?? '') }
}

// ---------------------------------------------------------------------------
// dshmarket update API v1 (fallback)
// ---------------------------------------------------------------------------

/** Load capabilities + update summary from dshmarket. */
export async function loadMarket() {
  let response
  try {
    response = await timedFetch(`${MARKET_API_BASE}/capabilities`, { headers: { accept: 'application/json' }, cache: 'no-store' })
  } catch (error) {
    throw marketError('MARKET_UNAVAILABLE', 0, error?.message)
  }
  if (!response.ok) throw marketError('MARKET_UNAVAILABLE', response.status, `HTTP ${response.status}`)
  const caps = await readJson(response)
  if (caps === null || typeof caps !== 'object' || typeof caps.schema !== 'string' || !caps.schema.startsWith('dsh-market/')) {
    throw marketError('MARKET_UNAVAILABLE', response.status, 'unexpected response')
  }
  if (caps.features?.updatesSummary !== true) throw marketError('MARKET_UNSUPPORTED', 0, 'updatesSummary not supported')
  const summaryPath = caps.endpoints?.updatesSummary ?? `${MARKET_API_BASE}/updates/summary`
  let summaryResponse
  try {
    summaryResponse = await timedFetch(summaryPath, { headers: { accept: 'application/json' }, cache: 'no-store' })
  } catch (error) {
    throw marketError('MARKET_UNAVAILABLE', 0, error?.message)
  }
  if (!summaryResponse.ok) throw marketError('MARKET_UNAVAILABLE', summaryResponse.status, `HTTP ${summaryResponse.status}`)
  const summary = await readJson(summaryResponse)
  if (summary === null || typeof summary !== 'object' || !Array.isArray(summary.packages)) {
    throw marketError('MARKET_UNAVAILABLE', summaryResponse.status, 'bad updates summary')
  }
  return { caps, summary }
}

/**
 * Poll a dshmarket or dsh-sundry operation to completion once we hold its id.
 * @param fetchPoll - async () => response for one poll (GET)
 */
async function pollOperation(operation, operationId, pollUrl, onProgress) {
  const deadline = Date.now() + 10 * 60 * 1000
  let polls = 0
  while (!TERMINAL_STATES.has(operation.state)) {
    if (Date.now() > deadline) return { failure: { state: 'failed', code: 'UPDATE_TIMEOUT', message: '' } }
    await sleep(1000)
    if (operationId === null) return { failure: { state: 'failed', code: 'UPDATE_FAILED', message: '' } }
    polls += 1
    let pollResponse
    try {
      pollResponse = await timedFetch(pollUrl(operationId), { headers: { accept: 'application/json' }, cache: 'no-store' })
    } catch (error) {
      if (polls < 600) continue
      return { failure: { state: 'failed', code: 'UPDATE_TIMEOUT', message: '' } }
    }
    if (pollResponse.status === 404) return { failure: { state: 'failed', code: 'OPERATION_LOST', message: '' } }
    if (!pollResponse.ok) continue
    const pollBody = await readJson(pollResponse)
    if (pollBody?.operation) operation = pollBody.operation
    if (typeof onProgress === 'function') onProgress(operation?.progress?.percent ?? null)
  }
  return { operation }
}

/**
 * Start one package update through dshmarket and poll its operation.
 * @returns succeeded { installedVersion, restartRequired, refreshRequired } or failed { code, message }
 */
export async function updateOne(caps, name, fallbackVersion, onProgress) {
  const endpoints = caps?.endpoints ?? {}
  const postPath = endpoints.updates ?? `${MARKET_API_BASE}/updates`
  const operationsPath = endpoints.operations ?? `${MARKET_API_BASE}/operations`
  let response
  try {
    response = await timedFetch(postPath, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({ packageName: name }),
    })
  } catch (error) {
    return { state: 'failed', code: 'FETCH_FAILED', message: String(error?.message ?? error) }
  }
  const body = await readJson(response)
  let operation = body?.operation ?? null
  const operationId = operationIdOf(body)
  if (operation === null && operationId !== null) operation = { operationId, state: 'running' }
  if (operation === null) return { state: 'failed', ...failureOfBody(body, response.status) }
  const polled = await pollOperation(operation, operationId, (id) => `${operationsPath}?operationId=${encodeURIComponent(id)}`, onProgress)
  if (polled.failure) return polled.failure
  return resultOfOperation(polled.operation, fallbackVersion)
}

// ---------------------------------------------------------------------------
// dsh-sundry Host direct updater (primary): npm / GitHub + PluginManager
// ---------------------------------------------------------------------------

/** Ask the Host half to check updates through npm / GitHub. */
export async function loadHostCheck() {
  let lang = 'en'
  try { if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') lang = navigator.language } catch (error) { /* keep en */ }
  let response
  const runtime = bootVersion()
  try {
    response = await timedFetch(`${HOST_MARKET_ROUTE}?action=check&lang=${encodeURIComponent(lang)}${runtime === '' ? '' : `&runtime=${encodeURIComponent(runtime)}`}`, { headers: { accept: 'application/json' }, cache: 'no-store' }, 180000)
  } catch (error) {
    return { useDirect: false, reason: 'host-unreachable' }
  }
  if (!response.ok) return { useDirect: false, reason: 'host-http-' + response.status }
  const body = await readJson(response)
  if (body === null || typeof body !== 'object' || body.ok !== true) return { useDirect: false, reason: body?.code ?? 'host-refused' }
  const rawItems = Array.isArray(body.plugins) ? body.plugins : (Array.isArray(body.packages) ? body.packages : [])
  const items = rawItems.map((pkg) => ({
    ...pkg,
    installedVersion: typeof pkg.installedVersion === 'string' ? pkg.installedVersion : (typeof pkg.version === 'string' ? pkg.version : ''),
    version: typeof pkg.version === 'string' ? pkg.version : (typeof pkg.installedVersion === 'string' ? pkg.installedVersion : ''),
    updateAvailable: pkg.updateAvailable === true || pkg.status === 'update-available',
    gate: pkg.updateAvailable === true || pkg.status === 'update-available' ? 'host' : null,
    state: pkg.updateAvailable === true || pkg.status === 'update-available' ? 'pending' : 'idle',
  }))
  return {
    useDirect: true,
    total: typeof body.total === 'number' ? body.total : 0,
    items,
    failures: Array.isArray(body.failures) ? body.failures : [],
  }
}

/** Start one package update through the Host half and poll it to completion. */
export async function updateOneHost(target, onProgress) {
  let response
  try {
    response = await timedFetch(`${HOST_MARKET_ROUTE}?action=update`, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({
        name: target.name,
        version: target.latestVersion,
        updateType: target.updateType,
        ...(target.registry === undefined ? {} : { registry: target.registry }),
        ...(target.spec === undefined ? {} : { spec: target.spec }),
        ...(bootVersion() === '' ? {} : { runtime: bootVersion() }),
      }),
    })
  } catch (error) {
    return { state: 'failed', code: 'FETCH_FAILED', message: String(error?.message ?? error) }
  }
  const body = await readJson(response)
  if (response.status !== 202 && response.status !== 200) {
    return { state: 'failed', ...failureOfBody(body, response.status) }
  }
  const operationId = operationIdOf(body)
  if (operationId === null) return { state: 'failed', code: 'OPERATION_LOST', message: '' }
  const initial = body.operation ?? { operationId, state: 'running' }
  const polled = await pollOperation(initial, operationId,
    (id) => `${HOST_MARKET_ROUTE}?action=operation&id=${encodeURIComponent(id)}`, onProgress)
  if (polled.failure) return polled.failure
  return resultOfOperation(polled.operation, target.latestVersion)
}

/**
 * Unified update entry: Host direct when the target came from the npm/GitHub
 * check, dshmarket otherwise.
 */
export async function updateTarget(caps, target, onProgress) {
  if (target?.gate === 'host') return updateOneHost(target, onProgress)
  return updateOne(caps, target.name, target.latestVersion, onProgress)
}

/**
 * Unified load: try Host direct (npm/GitHub) first; fall back to dshmarket only
 * when the Host route says both are unreachable (or the Host route is unavailable).
 * @returns {{ source: 'direct'|'market', caps: object|null, total: number, targets: object[], managed: object[], failures: object[], fallbackReason?: string }}
 */
export async function loadMarketCompat({ force = false } = {}) {
  if (!force && checkCache !== null && Date.now() - checkCacheAt < CHECK_CACHE_TTL_MS) {
    return checkCache
  }
  if (checkInflight !== null) return checkInflight
  checkInflight = (async () => {
    const direct = await loadHostCheck()
    let result
    if (direct.useDirect) {
      result = { source: 'direct', caps: null, total: direct.total, items: direct.items, failures: direct.failures }
    } else {
      const loaded = await loadMarket()
      const groups = classifyUpdates(loaded.summary.packages, loaded.caps)
      const items = [
        ...groups.targets.map((pkg) => ({
          ...pkg,
          version: pkg.installedVersion,
          updateAvailable: true,
          status: 'update-available',
          updateType: 'registry',
          gate: 'market',
          state: 'pending',
          managedKind: null,
        })),
        ...groups.managed.map((pkg) => ({
          ...pkg,
          version: pkg.installedVersion,
          updateAvailable: true,
          status: 'managed',
          gate: null,
          state: 'idle',
        })),
      ]
      result = {
        source: 'market', caps: loaded.caps,
        total: typeof loaded.summary.checked === 'number' ? loaded.summary.checked : 0,
        items, failures: [],
        fallbackReason: direct.reason,
      }
    }
    checkCache = result
    checkCacheAt = Date.now()
    return result
  })().finally(() => { checkInflight = null })
  return checkInflight
}
