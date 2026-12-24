/**
 * 兼容性检查 Host 半身。
 *
 * 读取当前 profile 里已安装插件的 `package.json`，取出它们声明的 DSH
 * 兼容范围（`engines.dsh`；没有则取 `@deepseek-ai/dsh*` 的 peer 范围），
 * 与客户端送来的目标 DSH 版本比对，供设置页「兼容性」标签展示。
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import semver from 'semver'

export const COMPAT_ROUTE = '/api/dsh-sundry/compat'

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

/** 找出承载本插件的 profile 目录：优先显式环境变量，其次按依赖名扫描。 */
export function findProfileDir() {
  const explicit = process.env.DSH_PROFILE_DIR
  if (typeof explicit === 'string' && explicit !== '') {
    try {
      if (fs.existsSync(path.join(explicit, 'package.json'))) return explicit
    } catch {
      // fall through
    }
  }
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  const profiles = path.join(home, 'profiles')
  try {
    for (const entry of fs.readdirSync(profiles, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const dir = path.join(profiles, entry.name)
      try {
        const manifest = readJson(path.join(dir, 'package.json'))
        if (manifest?.dependencies?.['dsh-sundry']) return dir
      } catch {
        // next profile
      }
    }
    const desktop = path.join(profiles, 'desktop')
    if (fs.existsSync(path.join(desktop, 'package.json'))) return desktop
  } catch {
    // no profiles directory
  }
  return null
}

function kindOf(name, source) {
  if (name.startsWith('@deepseek-ai/')) return 'official'
  if (typeof source === 'string' && /^(link:|file:)/i.test(source)) return 'local'
  return 'community'
}

function rangeSatisfies(target, range) {
  if (typeof range !== 'string' || range.trim() === '') return null
  if (semver.validRange(range, { loose: true }) === null) return null
  try {
    return semver.satisfies(target, range, { includePrerelease: true, loose: true })
  } catch {
    return null
  }
}

function inspectManifest(manifest, target) {
  const ranges = []
  if (typeof manifest?.engines?.dsh === 'string' && manifest.engines.dsh.trim() !== '') {
    ranges.push({ source: 'engines.dsh', range: manifest.engines.dsh })
  } else {
    for (const [peer, range] of Object.entries(manifest?.peerDependencies ?? {})) {
      if (peer.startsWith('@deepseek-ai/dsh')) ranges.push({ source: `peer ${peer}`, range: String(range) })
    }
  }
  const checks = ranges.map((r) => ({ ...r, ok: rangeSatisfies(target, r.range) }))
  const failed = checks.filter((c) => c.ok === false)
  const unknown = checks.filter((c) => c.ok === null)
  let status = 'ok'
  if (ranges.length === 0) status = 'undeclared'
  else if (failed.length > 0) status = 'bad'
  else if (unknown.length === checks.length) status = 'undeclared'
  return {
    ranges,
    status,
    note: failed.length > 0 ? failed.map((f) => `${f.source} 不匹配`).join('；') : '',
  }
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

const DSH_PACKAGE = '@deepseek-ai/dsh'
let versionCache = { at: 0, tags: {}, versions: [] }

/** 读取 npm 上 DSH 的已发布版本，缓存 10 分钟；失败返回空列表由调用方兜底。 */
async function loadDshVersions() {
  const now = Date.now()
  if (now - versionCache.at < 10 * 60_000 && versionCache.versions.length > 0) return versionCache
  try {
    const response = await fetch(`https://registry.npmjs.org/${encodeURIComponent(DSH_PACKAGE)}`, {
      headers: { accept: 'application/json', 'user-agent': 'dsh-sundry' },
      signal: AbortSignal.timeout(6000),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const doc = await response.json()
    const tags = doc?.['dist-tags'] ?? {}
    const versions = Object.keys(doc?.versions ?? {}).filter((v) => semver.valid(v) !== null)
    versions.sort((a, b) => semver.rcompare(a, b))
    versionCache = { at: now, tags, versions }
    return versionCache
  } catch {
    return { at: now, tags: {}, versions: [] }
  }
}

/** @returns {(request: import('node:http').IncomingMessage, response: import('node:http').ServerResponse) => Promise<void>} */
export function createCompatHandler() {
  return async function handler(request, response) {
    let url
    try {
      url = new URL(typeof request.url === 'string' ? request.url : '/', 'http://dsh.internal')
    } catch {
      return sendJson(response, 400, { ok: false, error: 'bad request url' })
    }
    if (request.method !== 'GET') return sendJson(response, 405, { ok: false, error: 'method not allowed' })
    if (url.searchParams.get('action') === 'versions') {
      const current = url.searchParams.get('current') ?? ''
      const loaded = await loadDshVersions()
      const versions = new Set(loaded.versions.slice(0, 15))
      if (semver.valid(current) !== null) versions.add(current)
      return sendJson(response, 200, {
        ok: true,
        current,
        tags: loaded.tags,
        versions: [...versions].sort((a, b) => semver.rcompare(a, b)),
      })
    }
    const target = url.searchParams.get('dsh') ?? ''
    if (semver.valid(target) === null) return sendJson(response, 400, { ok: false, error: 'invalid dsh version' })

    const profile = findProfileDir()
    if (profile === null) return sendJson(response, 500, { ok: false, error: 'profile directory not found' })
    let dependencies
    try {
      dependencies = Object.entries(readJson(path.join(profile, 'package.json')).dependencies ?? {})
    } catch (error) {
      return sendJson(response, 500, { ok: false, error: String(error?.message ?? error) })
    }
    const plugins = dependencies.map(([name, spec]) => {
      const base = { name, type: kindOf(name, spec) }
      try {
        const manifest = readJson(path.join(profile, 'node_modules', ...name.split('/'), 'package.json'))
        const inspected = inspectManifest(manifest, target)
        return { ...base, version: manifest.version ?? '?', ...inspected }
      } catch {
        return { ...base, version: '?', ranges: [], status: 'missing', note: '读取不到已安装的 package.json' }
      }
    })
    plugins.sort((a, b) => {
      const rank = { bad: 0, missing: 1, undeclared: 2, ok: 3 }
      return (rank[a.status] - rank[b.status]) || a.name.localeCompare(b.name)
    })
    return sendJson(response, 200, {
      ok: true,
      dshVersion: target,
      profile,
      total: plugins.length,
      counts: {
        ok: plugins.filter((p) => p.status === 'ok').length,
        bad: plugins.filter((p) => p.status === 'bad').length,
        undeclared: plugins.filter((p) => p.status === 'undeclared').length,
        missing: plugins.filter((p) => p.status === 'missing').length,
      },
      plugins,
    })
  }
}
