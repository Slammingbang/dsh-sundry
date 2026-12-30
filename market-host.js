/**
 * Host half of the dsh-sundry plugin updater.
 *
 * Primary source of truth is npm (registry metadata) and GitHub (commit +
 * raw package.json) for the plugins installed in this profile. Updates are
 * delegated to DSH's own in-process PluginManager (`updateBundle`), which
 * replaces a registry bundle from its registry or a Git bundle from a pinned
 * commit and rolls back on failure. dshmarket is NOT used here; the client
 * falls back to dshmarket's public API only when this check reports that both
 * npm and GitHub are unreachable.
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import semver from 'semver'
import { findProfileDir } from './compat-host.js'

export const MARKET_HOST_ROUTE = '/api/dsh-sundry/market-updates'

const SEMVER = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/
const FULL_SHA = /^[0-9a-f]{40}$/i
const PACKAGE_NAME = /^(?:@[a-z0-9~][a-z0-9._~-]*\/)?[a-z0-9~][a-z0-9._~-]*$/i
const VERSION_ARG = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/
/** Tags DSH's own packages (and other prerelease lines) publish under. */
const PRERELEASE_TAGS = ['next', 'alpha', 'beta', 'canary']
const OFFICIAL_DSH_PACKAGE = /^@deepseek-ai\/dsh(?:-|$)/

export function isDshOfficialPackage(name) {
  return typeof name === 'string' && OFFICIAL_DSH_PACKAGE.test(name)
}

/** A profile dependency that pnpm resolves from a registry under the package's own name. */
export function isRegistryDependencySpec(spec) {
  if (typeof spec !== 'string') return false
  const value = spec.trim()
  if (value === '') return false
  if (/^(?:link:|file:|git\+|github:|gitlab:|bitbucket:|https?:|ssh:|npm:|workspace:|portal:)/i.test(value)) return false
  return semver.validRange(value, { loose: true }) !== null
}

export function parseSemver(value) {
  const match = SEMVER.exec(String(value ?? '').trim())
  if (match === null) return null
  return {
    major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]),
    prerelease: match[4] === undefined ? [] : match[4].split('.'),
  }
}

/** Compare two semver strings; returns negative/zero/positive. */
export function compareSemver(left, right) {
  const a = parseSemver(left)
  const b = parseSemver(right)
  if (a === null || b === null) return 0
  for (const key of ['major', 'minor', 'patch']) {
    if (a[key] !== b[key]) return a[key] > b[key] ? 1 : -1
  }
  if (a.prerelease.length === 0 && b.prerelease.length === 0) return 0
  if (a.prerelease.length === 0) return 1
  if (b.prerelease.length === 0) return -1
  const length = Math.max(a.prerelease.length, b.prerelease.length)
  for (let i = 0; i < length; i++) {
    const x = a.prerelease[i]
    const y = b.prerelease[i]
    if (x === undefined) return -1
    if (y === undefined) return 1
    if (x === y) continue
    const xNumeric = /^\d+$/.test(x)
    const yNumeric = /^\d+$/.test(y)
    if (xNumeric && yNumeric) return Number(x) > Number(y) ? 1 : -1
    if (xNumeric) return -1
    if (yNumeric) return 1
    return x > y ? 1 : -1
  }
  return 0
}

/** Ordered registry URLs to ask: configured registry, then fallbacks, then pnpm's resolved one. */
export function registryList(registries) {
  const seen = new Set()
  const add = (value) => {
    if (typeof value !== 'string' || value.trim() === '') return
    if (!/^https?:\/\//i.test(value.trim())) return
    const normalized = value.trim().replace(/\/+$/, '')
    if (seen.has(normalized)) return
    seen.add(normalized)
  }
  if (typeof registries?.registry === 'string') add(registries.registry)
  else if (typeof registries?.resolved === 'string') add(registries.resolved)
  for (const fallback of Array.isArray(registries?.fallbackRegistries) ? registries.fallbackRegistries : []) add(fallback)
  add(registries?.resolved)
  if (seen.size === 0) add('https://registry.npmjs.org')
  return [...seen]
}

/** Metadata URL for one package on a registry (scoped names encode the slash). */
export function packageMetadataUrl(registry, name) {
  const base = String(registry).replace(/\/+$/, '')
  return `${base}/${String(name).replace('/', '%2f')}`
}

/** Tiny dist-tags endpoint; avoids downloading the full version history. */
export function packageDistTagsUrl(registry, name) {
  const base = String(registry).replace(/\/+$/, '')
  return `${base}/-/package/${String(name).replace('/', '%2f')}/dist-tags`
}

async function fetchRegistryJson(fetchImpl, url, accept, timeoutMs) {
  let response
  try {
    response = await fetchWithTimeout(fetchImpl, url, {
      headers: { accept, 'user-agent': 'dsh-sundry' },
    }, timeoutMs)
  } catch (error) {
    return {
      ok: false,
      status: 0,
      error: error?.name === 'AbortError' ? 'timeout' : String(error?.message ?? error),
      network: true,
    }
  }
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: `HTTP ${response.status}`,
      network: response.status >= 500 || response.status === 429,
    }
  }
  try {
    return { ok: true, status: response.status, data: await response.json(), network: false }
  } catch (error) {
    return { ok: false, status: response.status, error: 'invalid registry response', network: true }
  }
}

/** Parse a commit-pinned Git spec of the form `github:owner/repo#<sha>&path:dir` or the HTTPS equivalent. */
export function parsePinnedGithubSpec(spec) {
  if (typeof spec !== 'string') return null
  const hash = spec.indexOf('#')
  if (hash < 0) return null
  const parameters = spec.slice(hash + 1).split('&')
  const paths = parameters.filter((part) => part.startsWith('path:'))
  const others = parameters.filter((part) => !part.startsWith('path:'))
  if (paths.length > 1 || others.length !== 1 || !FULL_SHA.test(others.join(''))) return null
  let location = spec.slice(0, hash)
    .replace(/^github:/i, 'github.com/')
    .replace(/^git\+/i, '')
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
    .replace(/^[^@/]+@/, '')
    .replace(/^([^/:]+):(?!\d)/, '$1/')
    .replace(/\/+$/, '')
    .replace(/\.git$/i, '')
    .replace(/^[^/]+/, (host) => host.toLowerCase())
  const parts = location.split('/')
  if (parts.length !== 3) return null
  const [host, owner, repo] = parts
  if (host !== 'github.com' && host !== 'www.github.com') return null
  if (owner === '' || repo === '') return null
  return {
    host: 'github.com', owner, repo, sha: others[0],
    dir: (paths[0]?.slice('path:'.length) ?? '').replace(/^\/+|\/+$/g, ''),
    spec,
  }
}

/** Replace the full-commit parameter of a pinned Git spec, preserving its repository, shorthand and path. */
export function pinnedSpecWithCommit(spec, newSha) {
  const hash = spec.indexOf('#')
  if (hash < 0 || !FULL_SHA.test(newSha)) return null
  let replaced = false
  const parameters = spec.slice(hash + 1).split('&').map((part) => {
    if (!FULL_SHA.test(part)) return part
    replaced = true
    return newSha
  })
  if (!replaced) return null
  return spec.slice(0, hash + 1) + parameters.join('&')
}

async function fetchWithTimeout(fetchImpl, url, init, timeoutMs) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetchImpl(url, { ...(init ?? {}), signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Newest prerelease tag strictly above the installed version, or null.
 *
 * `latest` can sit on an older line than what is installed: DSH's own packages
 * publish the rc line under `next`, so a host-aligned build is invisible to an
 * updater that only reads `latest`. Reporting it keeps the gap visible without
 * treating it as an automatic update.
 */
export function newestPrereleaseTag(tags, installed) {
  if (tags === null || typeof tags !== 'object') return null
  let best = null
  for (const tag of PRERELEASE_TAGS) {
    const version = tags[tag]
    if (typeof version !== 'string' || parseSemver(version) === null) continue
    if (compareSemver(version, installed) <= 0) continue
    if (best === null || compareSemver(version, best.version) > 0) best = { tag, version }
  }
  return best
}

/** Ask npm registries for the package's latest dist-tag and compare it with the installed version. */
export async function checkRegistryPackage({ manager, registries, name, installed, fetchImpl, timeoutMs = 9000, runtimeVersion = '' }) {
  if (registries === undefined) {
    try { registries = typeof manager.registries === 'function' ? await manager.registries() : null } catch (error) { registries = null }
  }
  const list = registryList(registries)
  let lastError = ''
  let network = false
  for (const registry of list) {
    const tagsResult = await fetchRegistryJson(fetchImpl, packageDistTagsUrl(registry, name), 'application/json', timeoutMs)
    let tags = tagsResult.ok && tagsResult.data !== null && typeof tagsResult.data === 'object' && !Array.isArray(tagsResult.data)
      ? tagsResult.data
      : null
    if (tags === null || typeof tags.latest !== 'string') {
      if (tagsResult.network === true) {
        lastError = tagsResult.error ?? 'registry unreachable'
        network = true
        continue
      }
      const metadataResult = await fetchRegistryJson(
        fetchImpl,
        packageMetadataUrl(registry, name),
        'application/vnd.npm.install-v1+json, application/json;q=0.8',
        timeoutMs,
      )
      if (!metadataResult.ok) {
        lastError = metadataResult.status === 404 ? 'not-found' : (metadataResult.error ?? 'registry unreachable')
        network = metadataResult.network === true
        continue
      }
      tags = metadataResult.data?.['dist-tags'] ?? null
    }
    const latest = tags?.latest
    if (typeof latest !== 'string' || parseSemver(latest) === null) { lastError = 'no latest tag'; continue }
    const updateAvailable = compareSemver(latest, installed) > 0
    const prerelease = updateAvailable ? null : newestPrereleaseTag(tags, installed)
    // A DSH official package whose newest prerelease equals the running DSH
    // version is the host-aligned build (DSH 0.4.1-alpha.1 + sidechat
    // 0.4.1-alpha.1). Offer it as a real update; other prereleases stay a hint.
    const aligned = !updateAvailable && prerelease !== null
      && isDshOfficialPackage(name)
      && parseSemver(runtimeVersion) !== null
      && prerelease.version === runtimeVersion
    if (aligned) {
      return {
        answered: true,
        latestVersion: prerelease.version,
        updateAvailable: true,
        updateType: 'registry',
        registry,
        alignedRuntime: true,
        prereleaseVersion: prerelease.version,
        prereleaseTag: prerelease.tag,
      }
    }
    return {
      answered: true,
      latestVersion: latest,
      updateAvailable,
      updateType: 'registry',
      registry,
      ...(prerelease === null ? {} : { prereleaseVersion: prerelease.version, prereleaseTag: prerelease.tag }),
    }
  }
  return { answered: false, error: lastError || 'registry unreachable', network }
}

/** Ask GitHub for the default-branch head commit and read that commit's package.json version. */
export async function checkGithubPackage({ name, installed, source, fetchImpl, timeoutMs = 9000 }) {
  const parsed = parsePinnedGithubSpec(source)
  if (parsed === null) return { answered: false, error: 'unsupported git source', network: false }
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'dsh-sundry' }
    let response
    try {
      response = await fetchWithTimeout(fetchImpl, `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/commits/HEAD`, { headers }, timeoutMs)
    } catch (error) {
    return { answered: false, error: error?.name === 'AbortError' ? 'timeout' : String(error?.message ?? error), network: true }
  }
  if (!response.ok) {
    const network = response.status >= 500 || response.status === 429
    return { answered: false, error: `GitHub HTTP ${response.status}`, network }
  }
  let commit
  try { commit = await response.json() } catch (error) { return { answered: false, error: 'invalid GitHub response', network: true } }
  const sha = commit?.sha
  if (typeof sha !== 'string' || !FULL_SHA.test(sha)) return { answered: false, error: 'GitHub returned no commit', network: true }
  if (sha.toLowerCase() === parsed.sha.toLowerCase()) return { answered: true, updateAvailable: false, updateType: 'git', spec: parsed.spec, commit: sha }
  const rawBase = `https://raw.githubusercontent.com/${parsed.owner}/${parsed.repo}/${sha}`
  const manifestUrl = `${rawBase}/${parsed.dir === '' ? '' : parsed.dir + '/'}package.json`
  let manifestResponse
  try {
    manifestResponse = await fetchWithTimeout(fetchImpl, manifestUrl, { headers: { accept: 'application/json', 'user-agent': 'dsh-sundry' } }, timeoutMs)
  } catch (error) {
    return { answered: false, error: error?.name === 'AbortError' ? 'timeout' : String(error?.message ?? error), network: true }
  }
  if (!manifestResponse.ok) return { answered: false, error: `GitHub raw HTTP ${manifestResponse.status}`, network: manifestResponse.status >= 500 }
  let manifest
  try { manifest = await manifestResponse.json() } catch (error) { return { answered: false, error: 'invalid GitHub package.json', network: true } }
  const latestVersion = manifest?.version
  if (typeof latestVersion !== 'string' || parseSemver(latestVersion) === null) return { answered: false, error: 'GitHub package.json has no semver version', network: false }
  if (compareSemver(latestVersion, installed) <= 0) return { answered: true, updateAvailable: false, updateType: 'git', commit: sha }
  const spec = pinnedSpecWithCommit(parsed.spec, sha)
  if (spec === null) return { answered: false, error: 'cannot build pinned git spec', network: false }
  return { answered: true, updateAvailable: true, updateType: 'git', spec, latestVersion, commit: sha }
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length)
  let next = 0
  const run = async () => {
    for (;;) {
      const index = next++
      if (index >= items.length) return
      results[index] = await worker(items[index], index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run))
  return results
}

function resolveLocalized(value, fallback, lang) {
  if (typeof value === 'string') return value
  if (value !== null && typeof value === 'object') {
    const normalized = String(lang ?? 'en').toLowerCase()
    for (const key of [normalized, normalized.split('-')[0], 'zh', 'en']) {
      if (typeof value[key] === 'string' && value[key] !== '') return value[key]
    }
  }
  return fallback
}

function nonUpdatableReason(bundle) {
  if (bundle.official === true) return 'official'
  if (bundle.availability === 'installation') return 'builtin'
  if (bundle.readOnlyReason !== undefined) return 'managed'
  if (typeof bundle.source === 'string' && /^(?:link:|file:)/i.test(bundle.source)) return 'local'
  return 'manual'
}

const STATUS_RANK = { 'update-available': 0, 'check-failed': 1, 'up-to-date': 2, 'not-updatable': 3 }

/**
 * Check installed profile bundles using npm / GitHub only.
 * Returns every installed plugin with its metadata and check result, so the UI
 * can list them like a normal plugin page (description, current version, latest).
 * @returns {{ ok: boolean, total?: number, checked?: number, plugins?: object[], failures?: object[], code?: string, message?: string }}
 */
export async function checkDirect(manager, fetchImpl, timeoutMs = 9000, lang = 'en', runtimeVersion = '') {
  if (manager === undefined || manager === null) return { ok: false, code: 'HOST_UNAVAILABLE', message: 'pluginManager service is unavailable' }
  let bundles
  try { bundles = await manager.listBundles() } catch (error) {
    return { ok: false, code: 'HOST_UNAVAILABLE', message: String(error?.message ?? error) }
  }
  const installed = bundles.filter((bundle) => bundle.installed === true)
  const profileDir = findProfileDir()
  let dependencies = {}
  if (profileDir !== null) {
    try { dependencies = JSON.parse(fs.readFileSync(path.join(profileDir, 'package.json'), 'utf8')).dependencies ?? {} } catch { dependencies = {} }
  }
  // A bundle refused as incompatible loses its source and update kind in
  // listBundles, which also makes updateBundle refuse it. Recover the kind
  // from the profile dependency so the update page can still offer it.
  const recoveredKind = new Map()
  const kindOf = (bundle) => {
    if (bundle.update === 'registry' || bundle.update === 'git') return bundle.update
    if (recoveredKind.has(bundle.name)) return recoveredKind.get(bundle.name)
    const spec = dependencies[bundle.name]
    if (bundle.error?.code === 'incompatible-version' && typeof spec === 'string') {
      if (parsePinnedGithubSpec(spec) !== null) { recoveredKind.set(bundle.name, 'git'); return 'git' }
      if (isRegistryDependencySpec(spec)) { recoveredKind.set(bundle.name, 'registry'); return 'registry' }
    }
    return undefined
  }
  const eligible = installed.filter((bundle) => kindOf(bundle) !== undefined && typeof bundle.version === 'string' && typeof bundle.name === 'string')
  let registries = null
  try {
    registries = typeof manager.registries === 'function'
      ? await Promise.race([manager.registries(), new Promise((resolve) => setTimeout(() => resolve(null), 5000))])
      : null
  } catch (error) { registries = null }
  let outcomes = []
  if (eligible.length > 0) {
    outcomes = await mapLimit(eligible, 4, async (bundle) => {
      let result
      if (kindOf(bundle) === 'git') {
        result = await checkGithubPackage({ name: bundle.name, installed: bundle.version, source: bundle.source ?? dependencies[bundle.name] ?? '', fetchImpl, timeoutMs })
      } else {
        result = await checkRegistryPackage({ manager, registries, name: bundle.name, installed: bundle.version, fetchImpl, timeoutMs, runtimeVersion })
      }
      return { bundle, result }
    })
  }

  let succeeded = 0
  let networkFailures = 0
  const failures = []
  const outcomeByName = new Map()
  for (const { bundle, result } of outcomes) {
    outcomeByName.set(bundle.name, result)
    if (result.answered === true) succeeded += 1
    else {
      if (result.network === true) networkFailures += 1
      failures.push({ name: bundle.name, code: result.network === true ? 'NETWORK' : 'CHECK_FAILED', message: result.error ?? 'check failed' })
    }
  }
  if (succeeded === 0 && networkFailures > 0) {
    return { ok: false, code: 'DIRECT_UNREACHABLE', message: 'npm and GitHub are unreachable', failures }
  }
  const plugins = installed.map((bundle) => {
    const meta = bundle.meta ?? {}
    const title = resolveLocalized(meta.title, bundle.name, lang)
    const description = resolveLocalized(meta.description, typeof bundle.description === 'string' ? bundle.description : '', lang)
    const plugin = {
      name: bundle.name,
      title: title === '' ? bundle.name : title,
      description,
      version: typeof bundle.version === 'string' ? bundle.version : '',
      installedVersion: typeof bundle.version === 'string' ? bundle.version : '',
      enabled: bundle.enabled === true,
      official: bundle.official === true,
      availability: bundle.availability ?? 'profile',
      ...(typeof meta.icon === 'string' && meta.icon !== '' ? { icon: meta.icon } : {}),
    }
    const kind = kindOf(bundle)
    if (kind === 'registry' || kind === 'git') {
      const result = outcomeByName.get(bundle.name)
      if (result?.answered === true) {
        plugin.updateType = result.updateType
        if (result.updateAvailable === true && typeof result.latestVersion === 'string') {
          plugin.status = 'update-available'
          plugin.updateAvailable = true
          plugin.latestVersion = result.latestVersion
          if (result.registry !== undefined) plugin.registry = result.registry
          if (result.spec !== undefined) plugin.spec = result.spec
          if (result.alignedRuntime === true) plugin.alignedRuntime = true
        } else {
          plugin.status = 'up-to-date'
          plugin.updateAvailable = false
          if (typeof result.latestVersion === 'string') plugin.latestVersion = result.latestVersion
          if (typeof result.prereleaseVersion === 'string') plugin.prereleaseVersion = result.prereleaseVersion
          if (typeof result.prereleaseTag === 'string') plugin.prereleaseTag = result.prereleaseTag
        }
      } else {
        plugin.status = 'check-failed'
        plugin.updateAvailable = false
        plugin.updateType = kind
        plugin.error = result?.error ?? 'check failed'
      }
    } else {
      plugin.status = 'not-updatable'
      plugin.updateAvailable = false
      plugin.reason = nonUpdatableReason(bundle)
    }
    return plugin
  })
  plugins.sort((a, b) => (STATUS_RANK[a.status] - STATUS_RANK[b.status]) || a.name.localeCompare(b.name))
  return { ok: true, total: installed.length, checked: eligible.length, plugins }
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload)
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(Buffer.byteLength(body)),
    'cache-control': 'no-store',
  })
  response.end(body)
}

async function readJsonBody(request, limit = 64 * 1024) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > limit) return null
    chunks.push(chunk)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch (error) { return null }
}

function failureRecord(code, message) {
  return {
    operationId: '',
    state: 'failed',
    failure: { code: String(code || 'UPDATE_FAILED'), message: String(message ?? '') },
  }
}

const PNPM_OUTPUT_LIMIT = 16000

/**
 * Locate the pnpm DSH Desktop uses for profile operations (bundled pnpm next to
 * its runtime). Falling back to a `pnpm` from PATH can pick a different major
 * version and rewrite node_modules metadata, making DSH's own pnpm relink every
 * package on the next update.
 */
export function resolvePnpmLauncher(env = process.env, argv = process.argv) {
  const candidates = []
  if (typeof env.DSH_PRIMARY_RUNTIME === 'string' && env.DSH_PRIMARY_RUNTIME !== '') {
    candidates.push(path.join(env.DSH_PRIMARY_RUNTIME, 'dependencies', 'pnpm', 'bin', 'pnpm.mjs'))
  }
  for (const arg of Array.isArray(argv) ? argv : []) {
    if (typeof arg === 'string' && /pnpm[\\/]bin[\\/]pnpm\.m?js$/i.test(arg)) candidates.push(arg)
  }
  for (const script of candidates) {
    if (!fs.existsSync(script)) continue
    const executable = env.DSH_DESKTOP_NODE_EXECUTABLE || env.DSH_NODE_EXECUTABLE || process.execPath
    const primaryRuntime = path.resolve(path.dirname(script), '..', '..', '..')
    const runtimeBin = path.join(path.dirname(primaryRuntime), 'bin')
    const childEnv = { ...env, ELECTRON_RUN_AS_NODE: '1', DSH_DESKTOP_NODE_EXECUTABLE: executable }
    const pathKey = Object.keys(childEnv).find((key) => key.toLowerCase() === 'path') ?? 'PATH'
    childEnv[pathKey] = [runtimeBin, env[pathKey] ?? ''].filter(Boolean).join(path.delimiter)
    return { command: executable, args: ['--expose-internals', script], env: childEnv }
  }
  return null
}

function rangeAccepts(version, range) {
  if (typeof range !== 'string' || range.trim() === '') return false
  if (semver.validRange(range, { loose: true }) === null) return false
  try {
    return semver.satisfies(version, range, { includePrerelease: true, loose: true })
  } catch {
    return false
  }
}

/**
 * Check a registry target manifest the way DSH decides compatibility:
 * `engines.dsh` alone when present, otherwise every `@deepseek-ai/dsh*` peer.
 * @returns An empty string when compatible, otherwise the reason.
 */
export function evaluateTargetManifest(manifest, runtimeVersion) {
  if (manifest === null || typeof manifest !== 'object') return 'target manifest is unavailable'
  if (parseSemver(runtimeVersion) === null) return 'running DSH version is unknown'
  if (manifest.dsh?.bundle === undefined) return 'target declares no DSH bundle'
  const engines = manifest.engines?.dsh
  if (typeof engines === 'string' && engines.trim() !== '') {
    return rangeAccepts(runtimeVersion, engines) ? '' : `engines.dsh ${engines} rejects DSH ${runtimeVersion}`
  }
  for (const [peer, range] of Object.entries(manifest.peerDependencies ?? {})) {
    if (!peer.startsWith('@deepseek-ai/dsh')) continue
    if (!rangeAccepts(runtimeVersion, String(range))) return `peer ${peer}@${String(range)} rejects DSH ${runtimeVersion}`
  }
  return ''
}

/** Fetch one exact version manifest from a registry without downloading its version history. */
export async function fetchTargetManifest(fetchImpl, registry, name, version, timeoutMs = 9000) {
  const base = typeof registry === 'string' && /^https?:\/\//i.test(registry) ? registry.replace(/\/+$/, '') : 'https://registry.npmjs.org'
  const url = `${base}/${String(name).replace('/', '%2f')}/${encodeURIComponent(version)}`
  try {
    const response = await fetchWithTimeout(fetchImpl, url, { headers: { accept: 'application/json', 'user-agent': 'dsh-sundry' } }, timeoutMs)
    if (!response.ok) return { ok: false, error: `HTTP ${response.status}` }
    const data = await response.json()
    const manifest = data?.versions?.[version] ?? data
    if (manifest === null || typeof manifest !== 'object') return { ok: false, error: 'invalid registry response' }
    return { ok: true, manifest }
  } catch (error) {
    return { ok: false, error: error?.name === 'AbortError' ? 'timeout' : String(error?.message ?? error) }
  }
}

/** Run `pnpm add <name>@<version> --save-exact` inside the profile directory. */
export function runPnpmAdd(profileDir, spec, options = {}) {
  const timeoutMs = options.timeoutMs ?? 240000
  // name@version and the optional registry were validated before this call;
  // keep the registry to characters a cmd/POSIX shell cannot interpret.
  const registry = typeof options.registry === 'string' && /^https?:\/\/[^\s"'<>|&^%()]+$/i.test(options.registry)
    ? options.registry
    : ''
  const argv = ['add', spec, '--save-exact', ...(registry === '' ? [] : [`--registry=${registry}`])]
  return new Promise((resolve) => {
    let output = ''
    let settled = false
    const launcher = resolvePnpmLauncher()
    const command = launcher !== null ? launcher.command : (process.platform === 'win32' ? (process.env.ComSpec || 'cmd.exe') : 'pnpm')
    const args = launcher !== null ? [...launcher.args, ...argv] : (process.platform === 'win32' ? ['/d', '/s', '/c', `pnpm.cmd ${argv.join(' ')}`] : argv)
    let child
    try {
      child = spawn(command, args, {
        cwd: profileDir, env: launcher !== null ? launcher.env : process.env, windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      resolve({ ok: false, output: String(error?.message ?? error), code: 'SPAWN_FAILED' })
      return
    }
    const finish = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }
    const timer = setTimeout(() => {
      try { child.kill() } catch { /* already gone */ }
      finish({ ok: false, output: `${output}\npnpm add timed out`, code: 'UPDATE_TIMEOUT' })
    }, timeoutMs)
    const collect = (chunk) => { output = (output + String(chunk)).slice(-PNPM_OUTPUT_LIMIT) }
    child.stdout?.on('data', collect)
    child.stderr?.on('data', collect)
    child.on('error', (error) => finish({ ok: false, output: String(error?.message ?? error), code: 'UPDATE_FAILED' }))
    child.on('close', (code) => finish({ ok: code === 0, output, code: code === 0 ? '' : 'UPDATE_FAILED' }))
  })
}

/**
 * Replace an installed bundle that `PluginManager.updateBundle` refuses because
 * its current version is incompatible. The target manifest is checked against
 * the running DSH version first, then installed directly into the profile.
 * The running process still needs a restart to load the new files.
 */
export async function directProfileUpdate({ manager, fetchImpl, timeoutMs = 9000, name, version, registry, runtimeVersion }) {
  const profileDir = findProfileDir()
  if (profileDir === null) return { ok: false, code: 'UPDATE_FAILED', message: 'profile directory not found' }
  let chosen = registry
  if (typeof chosen !== 'string' || !/^https?:\/\//i.test(chosen)) {
    try {
      const registries = typeof manager?.registries === 'function' ? await manager.registries() : null
      chosen = registryList(registries)[0]
    } catch {
      chosen = 'https://registry.npmjs.org'
    }
  }
  const fetched = await fetchTargetManifest(fetchImpl, chosen, name, version, timeoutMs)
  if (!fetched.ok) return { ok: false, code: 'CHECK_FAILED', message: `target manifest unavailable: ${fetched.error}` }
  const issue = evaluateTargetManifest(fetched.manifest, runtimeVersion)
  if (issue !== '') return { ok: false, code: 'incompatible-version', message: issue }
  const added = await runPnpmAdd(profileDir, `${name}@${version}`, { registry: chosen })
  if (!added.ok) return { ok: false, code: added.code || 'UPDATE_FAILED', message: added.output.trim() }
  let installed
  try {
    installed = JSON.parse(fs.readFileSync(path.join(profileDir, 'node_modules', ...name.split('/'), 'package.json'), 'utf8'))
  } catch (error) {
    return { ok: false, code: 'UPDATE_FAILED', message: `cannot read installed manifest: ${String(error?.message ?? error)}` }
  }
  if (installed.version !== version) {
    return { ok: false, code: 'RESOLVED_VERSION_MISMATCH', message: `expected ${version}, got ${String(installed.version)}` }
  }
  const after = evaluateTargetManifest(installed, runtimeVersion)
  if (after !== '') return { ok: false, code: 'incompatible-version', message: after }
  return { ok: true }
}

/**
 * Create the HTTP handler for the Host updater route. GET ?action=check runs the
 * direct npm/GitHub check; GET ?action=operation&id= polls an update; POST
 * ?action=update starts one update through PluginManager.updateBundle.
 */
export function createMarketHandler({ getManager, fetchImpl = (...args) => fetch(...args), timeoutMs = 9000 } = {}) {
  const operations = new Map()
  let sequence = 0

  async function runUpdate(op, manager, { name, version, updateType, registry, spec, runtimeVersion }) {
    try {
      let current
      try {
        const bundles = await manager.listBundles()
        current = bundles.find((bundle) => bundle.name === name)
      } catch { current = undefined }
      // updateBundle reads the listing for the installed copy; an incompatible
      // copy has no source there, so it can never be replaced through it.
      // Install the checked target straight into the profile with pnpm instead.
      if (updateType === 'registry' && current?.error?.code === 'incompatible-version') {
        const direct = await directProfileUpdate({ manager, fetchImpl, timeoutMs, name, version, registry, runtimeVersion })
        if (direct.ok) {
          Object.assign(op, {
            state: 'succeeded',
            installedVersion: version,
            outcome: {
              refreshRequired: false,
              restartRequired: true,
              rollback: { available: false, state: 'unavailable', detail: null },
            },
          })
        } else {
          Object.assign(op, failureRecord(direct.code, direct.message))
          op.packageName = name
        }
        return
      }
      const options = {}
      if (updateType === 'git') {
        if (typeof spec !== 'string' || spec === '') throw Object.assign(new Error('missing git spec'), { code: 'invalid-spec' })
        options.spec = spec
      } else if (typeof registry === 'string' && registry !== '') {
        options.registry = registry
      }
      if (typeof manager.updateBundle !== 'function') throw Object.assign(new Error('pluginManager.updateBundle unavailable'), { code: 'UPDATE_FAILED' })
      const result = await manager.updateBundle(name, version, options)
      const change = result?.result
      const application = change?.application
      if (application === 'applied' || application === 'restart-required') {
        Object.assign(op, {
          state: 'succeeded',
          installedVersion: change?.version || result?.to || version,
          outcome: {
            refreshRequired: application === 'applied',
            restartRequired: application === 'restart-required',
            rollback: { available: false, state: 'unavailable', detail: null },
          },
        })
      } else {
        const error = change?.error
        Object.assign(op, failureRecord(error?.code || application || 'UPDATE_FAILED', error?.diagnostic || change?.packageResult?.output || ''))
        op.packageName = name
      }
    } catch (error) {
      Object.assign(op, failureRecord(error?.code || 'UPDATE_FAILED', error?.message || String(error)))
      op.packageName = name
    } finally {
      op.finishedAt = Date.now()
    }
  }

  return async function handler(request, response) {
    let url
    try { url = new URL(typeof request.url === 'string' ? request.url : '/', 'http://dsh.internal') } catch (error) {
      return sendJson(response, 400, { error: 'bad request url' })
    }
    const action = url.searchParams.get('action') ?? ''
    try {
      if (request.method === 'GET' && action === 'check') {
        const manager = getManager?.()
        const result = await checkDirect(manager, fetchImpl, timeoutMs, url.searchParams.get('lang') ?? 'en', url.searchParams.get('runtime') ?? '')
        return sendJson(response, 200, result)
      }
      if (request.method === 'GET' && action === 'operation') {
        const id = url.searchParams.get('id') ?? ''
        const op = operations.get(id)
        if (op === undefined) return sendJson(response, 404, { error: 'operation not found' })
        return sendJson(response, 200, { operation: { ...op } })
      }
      if (request.method === 'POST' && action === 'update') {
        const body = await readJsonBody(request)
        if (body === null || typeof body !== 'object') return sendJson(response, 400, { error: 'invalid JSON body' })
        const name = body.name
        const version = body.version
        const updateType = body.updateType
        if (typeof name !== 'string' || !PACKAGE_NAME.test(name)) return sendJson(response, 400, { error: 'invalid package name' })
        if (typeof version !== 'string' || !VERSION_ARG.test(version)) return sendJson(response, 400, { error: 'invalid target version' })
        if (updateType !== 'registry' && updateType !== 'git') return sendJson(response, 400, { error: 'invalid updateType' })
        const manager = getManager?.()
        if (manager === undefined || manager === null || typeof manager.updateBundle !== 'function') {
          return sendJson(response, 503, { error: 'pluginManager service is unavailable' })
        }
        const operationId = `sundry-${Date.now().toString(36)}-${++sequence}`
        const op = { operationId, packageName: name, state: 'running', startedAt: Date.now() }
        operations.set(operationId, op)
        while (operations.size > 50) {
          const oldest = operations.keys().next().value
          if (oldest === undefined || oldest === operationId) break
          operations.delete(oldest)
        }
        // Run asynchronously: the HTTP reply carries the operation id immediately.
        void runUpdate(op, manager, {
          name, version, updateType,
          registry: typeof body.registry === 'string' ? body.registry : undefined,
          spec: typeof body.spec === 'string' ? body.spec : undefined,
          runtimeVersion: typeof body.runtime === 'string' && parseSemver(body.runtime) !== null ? body.runtime : '',
        })
        return sendJson(response, 202, { operationId })
      }
      return sendJson(response, 404, { error: 'unknown action' })
    } catch (error) {
      return sendJson(response, 500, { error: String(error?.message ?? error) })
    }
  }
}
