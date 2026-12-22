/**
 * Host half of the dsh-sundry GitHub overview.
 *
 * The browser never sees a token or raw `gh` output: this module runs the local
 * `gh` CLI with an argument array (never a shell string), normalizes the JSON
 * into the list contract, and returns short, stable error codes the Client maps
 * to localized copy. All calls are read-only.
 */
import { execFile } from 'node:child_process'

export const GITHUB_OVERVIEW_ROUTE = '/api/dsh-sundry/github-overview'

const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
const LIST_CACHE_TTL_MS = 60 * 1000
const GH_TIMEOUT_MS = 15 * 1000
const MAX_BUFFER = 8 * 1024 * 1024
const REASON_PRIORITY = ['review_requested', 'assigned', 'authored', 'replied', 'mention', 'involved', 'new_issue']

/** Repo shape plus no `.`/`..` path segments; the regex alone would accept `../x`. */
export function isValidRepo(value) {
  const repo = String(value ?? '')
  if (!REPO_PATTERN.test(repo)) return false
  return repo.split('/').every(part => part !== '.' && part !== '..')
}

function ghEnv() {
  return { ...process.env, GH_PROMPT_DISABLED: '1', NO_COLOR: '1' }
}

/** Map one `gh` failure to a short code; never expose stderr to the browser. */
export function classifyGhError(error, stderr = '') {
  const text = `${stderr}\n${error?.message ?? ''}`.toLowerCase()
  if (error?.code === 'ENOENT') return 'gh-unavailable'
  if (error?.killed === true || error?.signal === 'SIGTERM' || error?.code === 'ETIMEDOUT') return 'timeout'
  if (text.includes('rate limit') || text.includes('http 403')) return 'rate-limit'
  if (text.includes('authentication') || text.includes('not logged in')
    || text.includes('gh auth login') || text.includes('http 401') || text.includes('bad credentials')) {
    return 'gh-auth'
  }
  return 'gh-unavailable'
}

/** Run `gh` once. Resolves with a stable short error instead of rejecting. */
function execGh(args, { execFileImpl = execFile, timeoutMs = GH_TIMEOUT_MS } = {}) {
  return new Promise((resolve) => {
    try {
      execFileImpl('gh', args, {
        timeout: timeoutMs,
        windowsHide: true,
        maxBuffer: MAX_BUFFER,
        env: ghEnv(),
      }, (error, stdout, stderr) => {
        if (error) {
          resolve({ ok: false, error: classifyGhError(error, String(stderr ?? '')), stdout: '', stderr: String(stderr ?? '') })
          return
        }
        resolve({ ok: true, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') })
      })
    } catch (error) {
      resolve({ ok: false, error: classifyGhError(error), stdout: '', stderr: '' })
    }
  })
}

/** Run `gh` and parse JSON; a parse failure counts as an unreachable CLI. */
export async function ghJson(args, options) {
  const result = await execGh(args, options)
  if (!result.ok) return result
  try {
    return { ok: true, data: JSON.parse(result.stdout) }
  } catch (error) {
    return { ok: false, error: 'gh-unavailable' }
  }
}

function searchArgs(query, perPage = 50) {
  return ['api', '--method', 'GET', '/search/issues', '-f', `q=${query}`, '-f', `per_page=${perPage}`]
}

function repoFromApiUrl(url) {
  const match = /\/(?:repos)\/([^/]+)\/([^/]+)$/.exec(String(url ?? ''))
  return match === null ? '' : `${match[1]}/${match[2]}`
}

function labelsOf(labels) {
  if (!Array.isArray(labels)) return []
  return labels
    .map(label => (typeof label === 'string' ? label : label?.name))
    .filter(label => typeof label === 'string' && label !== '')
}

/** Normalize one `/search/issues` row. */
export function mapSearchItem(raw, reason) {
  if (raw === null || typeof raw !== 'object') return null
  const repo = repoFromApiUrl(raw.repository_url) || String(raw.repository?.full_name ?? '')
  const number = Number(raw.number)
  if (repo === '' || !Number.isInteger(number) || number <= 0) return null
  const type = raw.pull_request === undefined ? 'issue' : 'pr'
  return {
    key: `${repo}#${number}`,
    type,
    repo,
    number,
    title: String(raw.title ?? ''),
    url: String(raw.html_url ?? `https://github.com/${repo}/${type === 'pr' ? 'pull' : 'issues'}/${number}`),
    state: String(raw.state ?? 'open'),
    author: String(raw.user?.login ?? ''),
    labels: labelsOf(raw.labels),
    createdAt: String(raw.created_at ?? ''),
    updatedAt: String(raw.updated_at ?? ''),
    reasons: [reason],
    unread: false,
  }
}

/** Map a notification reason onto the overview categories. */
export function notificationReason(reason) {
  if (reason === 'review_requested') return 'review_requested'
  if (reason === 'assign' || reason === 'assignee') return 'assigned'
  if (reason === 'author' || reason === 'your_activity') return 'authored'
  if (reason === 'comment') return 'replied'
  if (reason === 'mention' || reason === 'team_mention') return 'mention'
  return 'involved'
}

/** Normalize one `/notifications` thread; non-issue subjects are skipped. */
export function mapNotificationThread(thread) {
  if (thread === null || typeof thread !== 'object') return null
  const repo = String(thread.repository?.full_name ?? '')
  const subjectUrl = String(thread.subject?.url ?? '')
  const match = /\/repos\/[^/]+\/[^/]+\/(issues|pulls)\/(\d+)$/.exec(subjectUrl)
  if (repo === '' || match === null) return null
  const number = Number(match[2])
  const type = match[1] === 'pulls' ? 'pr' : 'issue'
  const updatedAt = String(thread.updated_at ?? '')
  return {
    key: `${repo}#${number}`,
    type,
    repo,
    number,
    title: String(thread.subject?.title ?? ''),
    url: `https://github.com/${repo}/${type === 'pr' ? 'pull' : 'issues'}/${number}`,
    state: 'open',
    author: '',
    labels: [],
    createdAt: updatedAt,
    updatedAt,
    reasons: [notificationReason(String(thread.reason ?? ''))],
    unread: thread.unread === true,
  }
}

/** Sort merged reasons by display priority. */
export function sortReasons(reasons) {
  const set = new Set(Array.isArray(reasons) ? reasons : [])
  return REASON_PRIORITY.filter(reason => set.has(reason))
}

/** Merge rows that share `owner/repo#number`; keep the richer fields and newest timestamp. */
export function mergeOverviewItems(items) {
  const merged = new Map()
  for (const item of Array.isArray(items) ? items : []) {
    if (item === null || typeof item !== 'object' || typeof item.key !== 'string') continue
    const existing = merged.get(item.key)
    if (existing === undefined) {
      merged.set(item.key, { ...item, reasons: sortReasons(item.reasons), labels: [...(item.labels ?? [])] })
      continue
    }
    existing.reasons = sortReasons([...existing.reasons, ...(item.reasons ?? [])])
    existing.unread = existing.unread === true || item.unread === true
    if (Date.parse(item.updatedAt) > Date.parse(existing.updatedAt)) {
      existing.updatedAt = item.updatedAt
      if (item.title !== '') existing.title = item.title
      if (item.state !== '') existing.state = item.state
    }
    if (existing.author === '' && item.author !== '') existing.author = item.author
    if (existing.labels.length === 0 && Array.isArray(item.labels) && item.labels.length > 0) {
      existing.labels = [...item.labels]
    }
    if (existing.title === '' && item.title !== '') existing.title = item.title
    if (existing.url === '' && item.url !== '') existing.url = item.url
    if (existing.createdAt === '' && item.createdAt !== '') existing.createdAt = item.createdAt
  }
  return [...merged.values()]
}

/**
 * Collect list rows from search + notifications.
 * A single failed query does not fail the whole refresh.
 * @returns {{ ok: boolean, login?: string|null, items?: object[], unreadCount?: number, error?: string }}
 */
export async function collectOverview({ execFileImpl, timeoutMs } = {}) {
  const options = { execFileImpl, timeoutMs }
  const loginResult = await execGh(['api', 'user', '--jq', '.login'], options)
  if (!loginResult.ok) return { ok: false, error: loginResult.error }
  const login = loginResult.stdout.trim()
  if (login === '') return { ok: false, error: 'gh-auth' }

  const queries = [
    ['review_requested', searchArgs('is:pr is:open review-requested:@me sort:updated-desc')],
    ['assigned', searchArgs('is:issue is:open assignee:@me sort:updated-desc')],
    ['authored', searchArgs('is:issue is:open author:@me sort:updated-desc')],
    ['authored', searchArgs('is:pr is:open author:@me sort:updated-desc')],
    ['involved', searchArgs('is:issue is:open involves:@me sort:updated-desc')],
    ['involved', searchArgs('is:pr is:open involves:@me sort:updated-desc')],
    ['new_issue', searchArgs(`is:issue is:open user:${login} sort:created-desc`)],
  ]

  const [searchOutcomes, notificationResult] = await Promise.all([
    Promise.allSettled(queries.map(async ([reason, args]) => {
      const result = await ghJson(args, options)
      if (!result.ok) throw Object.assign(new Error(result.error), { code: result.error })
      return (Array.isArray(result.data?.items) ? result.data.items : [])
        .map(raw => mapSearchItem(raw, reason))
        .filter(item => item !== null)
    })),
    ghJson(['api', '--method', 'GET', '/notifications', '-f', 'all=false', '-f', 'per_page=50'], options),
  ])

  const items = []
  const failures = []
  for (const outcome of searchOutcomes) {
    if (outcome.status === 'fulfilled') items.push(...outcome.value)
    else failures.push(outcome.reason?.code ?? 'gh-unavailable')
  }
  if (notificationResult.ok && Array.isArray(notificationResult.data)) {
    for (const thread of notificationResult.data) {
      const item = mapNotificationThread(thread)
      if (item !== null) items.push(item)
    }
  } else if (!notificationResult.ok) {
    failures.push(notificationResult.error)
  }

  if (items.length === 0 && failures.length === queries.length + 1) {
    return { ok: false, error: failures.includes('rate-limit') ? 'rate-limit' : failures[0] ?? 'gh-unavailable' }
  }

  const merged = mergeOverviewItems(items)
  return {
    ok: true,
    login,
    items: merged,
    unreadCount: merged.filter(item => item.unread === true).length,
  }
}

/** Load one issue/PR detail, its body and its latest comments. */
export async function collectDetail({ repo, number, type, execFileImpl, timeoutMs } = {}) {
  if (!isValidRepo(repo) || !Number.isInteger(number) || number <= 0) {
    return { ok: false, error: 'bad-request' }
  }
  const options = { execFileImpl, timeoutMs }
  const issueResult = await ghJson(['api', `repos/${repo}/issues/${number}`], options)
  if (!issueResult.ok) return { ok: false, error: issueResult.error }
  const issue = issueResult.data ?? {}
  const isPr = type === 'pr' || issue.pull_request !== undefined
  let pull = null
  if (isPr) {
    const pullResult = await ghJson(['api', `repos/${repo}/pulls/${number}`], options)
    if (pullResult.ok) pull = pullResult.data
  }
  const commentsResult = await ghJson(['api', `repos/${repo}/issues/${number}/comments?per_page=20`], options)
  const comments = commentsResult.ok && Array.isArray(commentsResult.data)
    ? commentsResult.data.map(comment => ({
      author: String(comment?.user?.login ?? ''),
      body: String(comment?.body ?? ''),
      createdAt: String(comment?.created_at ?? ''),
    }))
    : []
  const state = pull?.merged === true ? 'merged' : String(pull?.state ?? issue.state ?? 'open')
  return {
    ok: true,
    item: {
      key: `${repo}#${number}`,
      type: isPr ? 'pr' : 'issue',
      repo,
      number,
      title: String(issue.title ?? pull?.title ?? ''),
      url: `https://github.com/${repo}/${isPr ? 'pull' : 'issues'}/${number}`,
      state,
      author: String(issue.user?.login ?? ''),
      labels: labelsOf(issue.labels),
      createdAt: String(issue.created_at ?? ''),
      updatedAt: String(issue.updated_at ?? ''),
      reasons: [],
      unread: false,
    },
    body: String(issue.body ?? ''),
    comments,
    error: null,
  }
}

/** Report whether `gh` exists, who is logged in, and the granted scopes. */
export async function collectStatus({ execFileImpl, timeoutMs, lastFetchAt = null } = {}) {
  const options = { execFileImpl, timeoutMs }
  const version = await execGh(['--version'], options)
  if (!version.ok) {
    return { ok: false, gh: false, login: null, scopes: [], lastFetchAt, error: version.error }
  }
  const loginResult = await execGh(['api', 'user', '--jq', '.login'], options)
  const authStatus = await execGh(['auth', 'status'], options)
  const scopes = []
  const scopeText = `${authStatus.stdout}\n${authStatus.stderr}`
  const scopeLine = /Token scopes:\s*(.+)/.exec(scopeText)
  if (scopeLine !== null) {
    for (const match of scopeLine[1].matchAll(/'([^']+)'/g)) scopes.push(match[1])
  }
  return {
    ok: true,
    gh: true,
    login: loginResult.ok && loginResult.stdout.trim() !== '' ? loginResult.stdout.trim() : null,
    scopes,
    lastFetchAt,
    error: loginResult.ok ? null : loginResult.error,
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

/**
 * Create the authenticated HTTP handler for the overview route.
 * @param {{ execFileImpl?: Function, timeoutMs?: number }} [options]
 */
export function createGithubOverviewHandler({ execFileImpl = execFile, timeoutMs = GH_TIMEOUT_MS } = {}) {
  const cache = { at: 0, data: null }
  let inflight = null

  async function list(force) {
    if (!force && cache.data !== null && Date.now() - cache.at < LIST_CACHE_TTL_MS) return cache.data
    if (inflight !== null) return inflight
    inflight = (async () => {
      const result = await collectOverview({ execFileImpl, timeoutMs })
      if (result.ok) {
        const data = { ...result, fetchedAt: new Date().toISOString(), stale: false, error: null }
        cache.at = Date.now()
        cache.data = data
        return data
      }
      if (cache.data !== null) return { ...cache.data, stale: true, error: result.error }
      return {
        ok: false, fetchedAt: null, login: null, unreadCount: 0, items: [], stale: false, error: result.error,
      }
    })().finally(() => { inflight = null })
    return inflight
  }

  return async function handler(request, response) {
    let url
    try {
      url = new URL(typeof request.url === 'string' ? request.url : '/', 'http://dsh.internal')
    } catch (error) {
      return sendJson(response, 400, { ok: false, error: 'bad-request' })
    }
    if (request.method !== 'GET') return sendJson(response, 405, { ok: false, error: 'method-not-allowed' })
    const action = url.searchParams.get('action') ?? 'list'
    try {
      if (action === 'list') {
        return sendJson(response, 200, await list(url.searchParams.get('force') === '1'))
      }
      if (action === 'detail') {
        const repo = url.searchParams.get('repo') ?? ''
        const number = Number(url.searchParams.get('number'))
        const type = url.searchParams.get('type') === 'pr' ? 'pr' : 'issue'
        if (!isValidRepo(repo) || !Number.isInteger(number) || number <= 0) {
          return sendJson(response, 400, { ok: false, error: 'bad-request' })
        }
        return sendJson(response, 200, await collectDetail({ repo, number, type, execFileImpl, timeoutMs }))
      }
      if (action === 'status') {
        return sendJson(response, 200, await collectStatus({
          execFileImpl, timeoutMs, lastFetchAt: cache.data?.fetchedAt ?? null,
        }))
      }
      return sendJson(response, 404, { ok: false, error: 'unknown-action' })
    } catch (error) {
      return sendJson(response, 500, { ok: false, error: 'gh-unavailable' })
    }
  }
}
