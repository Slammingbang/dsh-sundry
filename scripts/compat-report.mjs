#!/usr/bin/env node
/**
 * DSH 插件兼容性汇总。
 *
 * 扫描一个 profile 的全部依赖，读取每个插件声明的 DSH 兼容范围
 * （`engines.dsh` 与所有 `@deepseek-ai/*` peerDependencies），
 * 对照当前（或指定）DSH 版本判断：现在是否兼容、0.4 线是否还支持。
 *
 * 用法：
 *   node scripts/compat-report.mjs --dsh 0.3.0-rc.5
 *   node scripts/compat-report.mjs --dsh 0.3.0-rc.5 --profile D:/path/to/profile --out report.md
 *
 * 退出码：0 全部兼容；1 存在不兼容或未声明项（方便升级前用作门禁）。
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const args = process.argv.slice(2)
function arg(name, fallback) {
  const at = args.indexOf(`--${name}`)
  return at >= 0 && args[at + 1] ? args[at + 1] : fallback
}

const dshVersion = arg('dsh', process.env.DSH_VERSION)
const profileDir = path.resolve(arg('profile', path.join(process.env.DSH_HOME ?? 'D:/aitools/dsh/home', 'profiles', 'desktop')))
const outFile = arg('out', path.join(process.cwd(), `插件兼容性汇总-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.md`))

if (!dshVersion) {
  console.error('缺少 DSH 版本：用 --dsh <version> 或环境变量 DSH_VERSION 指定，例如 --dsh 0.3.0-rc.5')
  process.exit(2)
}

/** 依次尝试常见位置解析 semver。 */
function loadSemver(profile) {
  const candidates = [
    process.env.SEMVER_PATH,
    path.join(profile, 'package.json'),
    path.join(process.env.DSH_HOME ?? 'D:/aitools/dsh/home', 'dsh-runtimes', 'dsh-primary-runtime', 'dependencies', 'pnpm', 'dist', 'node_modules', 'semver', 'package.json'),
    path.join(process.cwd(), 'node_modules', 'semver', 'package.json'),
  ].filter(Boolean)
  for (const base of candidates) {
    try {
      const req = createRequire(base)
      const semver = req('semver')
      if (typeof semver.satisfies === 'function') return semver
    } catch {
      // try next
    }
  }
  return null
}

const semver = loadSemver(profileDir)
if (semver === null) {
  console.error('找不到 semver 模块。先 npm i -D semver，或用 SEMVER_PATH 指向含 semver 的 package.json。')
  process.exit(2)
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function installedManifest(name) {
  const parts = name.split('/')
  const dir = path.join(profileDir, 'node_modules', ...parts)
  return readJson(path.join(dir, 'package.json'))
}

function satisfies(version, range) {
  if (typeof range !== 'string' || range.trim() === '') return null
  if (semver.validRange(range, { loose: true }) === null) return null
  try {
    return semver.satisfies(version, range, { includePrerelease: true, loose: true })
  } catch {
    return null
  }
}

function collect() {
  const profile = readJson(path.join(profileDir, 'package.json'))
  const deps = Object.entries(profile.dependencies ?? {})
  const rows = []
  for (const [name, spec] of deps) {
    let manifest
    try {
      manifest = installedManifest(name)
    } catch {
      rows.push({ name, spec, version: null, type: kindOf(name, spec), ranges: [], status: 'missing', note: '未安装' })
      continue
    }
    const ranges = []
    // 有 engines.dsh 就以它为准：这是作者声明的宿主范围。
    // 没有时才回退到 @deepseek-ai/dsh* 的 peer 范围。cordis / schemastery
    // 是独立版本的库，不能拿 DSH 版本去套。
    if (manifest.engines?.dsh) {
      ranges.push({ source: 'engines.dsh', range: String(manifest.engines.dsh) })
    } else {
      for (const [peer, range] of Object.entries(manifest.peerDependencies ?? {})) {
        if (peer.startsWith('@deepseek-ai/dsh')) ranges.push({ source: `peer ${peer}`, range: String(range) })
      }
    }
    const checks = ranges.map((r) => ({ ...r, ok: satisfies(dshVersion, r.range) }))
    const failed = checks.filter((c) => c.ok === false)
    const unknownRanges = checks.filter((c) => c.ok === null)
    let status = 'ok'
    if (ranges.length === 0) status = 'undeclared'
    else if (failed.length > 0) status = 'bad'
    else if (unknownRanges.length === checks.length) status = 'undeclared'
    const at04 = ranges.length ? ranges.map((r) => satisfies('0.4.0', r.range)) : []
    const zero4 = ranges.length === 0 ? 'unknown' : at04.some((v) => v === true) ? 'ok' : 'blocked'
    rows.push({
      name,
      spec,
      version: manifest.version ?? '?',
      type: kindOf(name, spec),
      ranges,
      checks,
      status,
      zero4,
      note: failed.length ? failed.map((f) => `${f.source} 不匹配`).join('；') : '',
    })
  }
  return rows
}

function kindOf(name, spec) {
  if (name.startsWith('@deepseek-ai/')) return '官方'
  if (/^(link:|file:)/i.test(spec)) return '本地'
  return '社区'
}

/** 把所有 peer 范围压成一段可读描述：同值只显示一次。 */
function describeRanges(row) {
  if (row.ranges.length === 0) return '未声明'
  const engines = row.ranges.filter((r) => r.source === 'engines.dsh')
  if (engines.length > 0) return engines.map((r) => r.range).join(' / ')
  const unique = [...new Set(row.ranges.map((r) => r.range))]
  if (unique.length === 1) return unique[0]
  return `${unique.length} 组 peer 范围`
}

const rows = collect()
const counts = {
  total: rows.length,
  ok: rows.filter((r) => r.status === 'ok').length,
  bad: rows.filter((r) => r.status === 'bad').length,
  undeclared: rows.filter((r) => r.status === 'undeclared').length,
  missing: rows.filter((r) => r.status === 'missing').length,
}

const order = { bad: 0, missing: 1, undeclared: 2, ok: 3 }
rows.sort((a, b) => (order[a.status] - order[b.status]) || a.name.localeCompare(b.name))

const statusText = { ok: '✅ 兼容', bad: '❌ 不兼容', undeclared: '⚠️ 未声明', missing: '⛔ 缺失' }
const zero4Text = { ok: '可过', blocked: '会挡', unknown: '未知' }

const lines = []
lines.push('# DSH 插件兼容性汇总')
lines.push('')
lines.push(`- 生成时间：${new Date().toISOString()}`)
lines.push(`- DSH 版本：\`${dshVersion}\``)
lines.push(`- Profile：\`${profileDir}\``)
lines.push(`- 共 ${counts.total} 个依赖：兼容 ${counts.ok}，不兼容 ${counts.bad}，未声明 ${counts.undeclared}，缺失 ${counts.missing}`)
lines.push('')
lines.push('## 明细')
lines.push('')
lines.push('| 插件 | 类型 | 已装版本 | 声明 DSH 范围 | 当前 ' + dshVersion + ' | 0.4 线 | 备注 |')
lines.push('|---|---|---|---|---|---|---|')
for (const row of rows) {
  const note = row.note || (row.status === 'undeclared' ? '没有 engines.dsh，也没有 @deepseek-ai peer 依赖' : '')
  lines.push(`| \`${row.name}\` | ${row.type} | ${row.version ?? '—'} | ${describeRanges(row)} | ${statusText[row.status]} | ${zero4Text[row.zero4]} | ${note} |`)
}
lines.push('')
lines.push('## 怎么看')
lines.push('')
lines.push('- **声明 DSH 范围**：优先取 `engines.dsh`；没有就取 `@deepseek-ai/dsh*` peer 依赖的范围。`cordis` / `schemastery` 等独立版本的库不参与判断。')
lines.push('- **0.4 线**：拿 `0.4.0` 代入同一范围试算，`会挡` 表示升到 0.4 稳定版时会被宿主拒绝。')
lines.push('- **未声明**：插件没写兼容范围，宿主不会主动拦，但升级后是否可用只能实测，风险最高。')
lines.push('- 升级 DSH 前重跑：`node scripts/compat-report.mjs --dsh <新版本>`，先看 ❌ 与 ⚠️ 两类。')
lines.push('')

const markdown = lines.join('\n')
fs.mkdirSync(path.dirname(outFile), { recursive: true })
fs.writeFileSync(outFile, markdown, 'utf8')

console.log(markdown)
console.error(`\n[compat-report] written: ${outFile}`)
process.exit(counts.bad + counts.missing > 0 ? 1 : 0)
