// Pure helpers for the GitHub overview: grouping, ordering, unread state and handoff text.
// Kept free of React and DOM so they can be unit-tested with plain Node.

export const REASON_PRIORITY = ['review_requested', 'assigned', 'authored', 'replied', 'mention', 'involved', 'new_issue', 'completed']

export const CATEGORY_ORDER = ['all', ...REASON_PRIORITY]

const REASON_RANK = new Map(REASON_PRIORITY.map((reason, index) => [reason, index]))

/** Highest-priority reason rank of one item; unknown reasons sort last. */
export function primaryReasonRank(item) {
  let best = REASON_PRIORITY.length
  for (const reason of Array.isArray(item?.reasons) ? item.reasons : []) {
    const rank = REASON_RANK.get(reason)
    if (rank !== undefined && rank < best) best = rank
  }
  return best
}

/** Stable priority order: reason rank first, then newest update, then key. */
export function sortItems(items) {
  const decorated = (Array.isArray(items) ? items : []).map((item) => ({
    item,
    rank: primaryReasonRank(item),
    time: Date.parse(item?.updatedAt ?? ''),
    key: String(item?.key ?? ''),
  }))
  decorated.sort((left, right) => {
    const rank = left.rank - right.rank
    if (rank !== 0) return rank
    if (Number.isFinite(left.time) && Number.isFinite(right.time)) {
      const updated = right.time - left.time
      if (updated !== 0) return updated
    }
    return left.key.localeCompare(right.key)
  })
  return decorated.map((entry) => entry.item)
}

/** Filter the Completed view by item type ('all' | 'pr' | 'issue') and relative age. */
export function filterCompletedItems(items, type = 'all', range = 'all', now = Date.now()) {
  const days = range === '7d' ? 7 : range === '30d' ? 30 : range === '90d' ? 90 : null
  const cutoff = days === null ? null : now - days * 24 * 60 * 60 * 1000
  return (Array.isArray(items) ? items : []).filter((item) => {
    if (type === 'pr' && item?.type !== 'pr') return false
    if (type === 'issue' && item?.type !== 'issue') return false
    if (cutoff !== null) {
      const time = Date.parse(item?.updatedAt ?? '')
      if (!Number.isFinite(time) || time < cutoff) return false
    }
    return true
  })
}

/** Date-descending order (updatedAt newest first), used by the Completed view. */
export function sortByDateDesc(items) {
  const decorated = (Array.isArray(items) ? items : []).map((item) => ({
    item,
    time: Date.parse(item?.updatedAt ?? ''),
    key: String(item?.key ?? ''),
  }))
  decorated.sort((left, right) => {
    if (Number.isFinite(left.time) && Number.isFinite(right.time)) {
      const updated = right.time - left.time
      if (updated !== 0) return updated
    }
    return left.key.localeCompare(right.key)
  })
  return decorated.map((entry) => entry.item)
}

/**
 * Group rows by repository; groups keep the best priority of their members.
 * @returns {{ repo: string, items: object[] }[]}
 */
export function groupByRepo(items) {
  const groups = new Map()
  for (const item of sortItems(items)) {
    const repo = String(item?.repo ?? '')
    if (repo === '') continue
    const group = groups.get(repo)
    if (group === undefined) groups.set(repo, { repo, items: [item] })
    else group.items.push(item)
  }
  return [...groups.values()].sort((left, right) => {
    const rank = primaryReasonRank(left.items[0]) - primaryReasonRank(right.items[0])
    if (rank !== 0) return rank
    return left.repo.localeCompare(right.repo)
  })
}

function readSetOf(readKeys) {
  if (readKeys instanceof Set) return readKeys
  return new Set(Array.isArray(readKeys) ? readKeys : [])
}

/**
 * Whether one row still shows as unread.
 * Sources: `unread: true` from GitHub notifications, or a `new_issue` row
 * created after the local last-seen mark. Locally read keys always win.
 */
export function isUnreadItem(item, { readKeys, lastSeenAt } = {}) {
  if (item === null || typeof item !== 'object' || typeof item.key !== 'string') return false
  if (readSetOf(readKeys).has(item.key)) return false
  if (Array.isArray(item.reasons) && item.reasons.includes('completed')) return false
  if (item.unread === true) return true
  if (!Array.isArray(item.reasons) || !item.reasons.includes('new_issue')) return false
  const created = Date.parse(item.createdAt)
  const seen = Date.parse(lastSeenAt)
  return Number.isFinite(created) && Number.isFinite(seen) && created > seen
}

/** Number of rows the badge should show. */
export function computeUnreadCount(items, options = {}) {
  return (Array.isArray(items) ? items : []).filter(item => isUnreadItem(item, options)).length
}

/** Parse the persisted read-key array, ignoring malformed entries. */
export function parseReadKeys(raw) {
  if (typeof raw !== 'string' || raw === '') return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return [...new Set(parsed.filter(key => typeof key === 'string' && key !== ''))]
  } catch (error) {
    return []
  }
}

/** Format an ISO timestamp as a compact relative time. */
export function formatRelativeTime(iso, now = Date.now(), lang = 'zh') {
  const time = Date.parse(iso)
  if (!Number.isFinite(time)) return ''
  const delta = Math.max(0, now - time)
  const minute = 60 * 1000
  const hour = 60 * minute
  const day = 24 * hour
  if (delta < minute) return lang === 'zh' ? '刚刚' : 'just now'
  if (delta < hour) {
    const value = Math.floor(delta / minute)
    return lang === 'zh' ? `${value} 分钟前` : `${value}m ago`
  }
  if (delta < day) {
    const value = Math.floor(delta / hour)
    return lang === 'zh' ? `${value} 小时前` : `${value}h ago`
  }
  if (delta < 7 * day) {
    const value = Math.floor(delta / day)
    return lang === 'zh' ? `${value} 天前` : `${value}d ago`
  }
  const date = new Date(time)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const dayOfMonth = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${dayOfMonth}`
}

/** Fixed handoff template from the feature spec. */
export function buildHandoffText(item, body = '') {
  const type = item?.type === 'pr' ? 'PR' : 'issue'
  const labels = Array.isArray(item?.labels) && item.labels.length > 0 ? item.labels.join(', ') : '无'
  const summary = String(body ?? '').trim().slice(0, 1000) || '（无正文）'
  return [
    `请处理这个 GitHub ${type}：`,
    `- 仓库：${item?.repo ?? ''}`,
    `- 编号：#${item?.number ?? ''}`,
    `- 标题：${item?.title ?? ''}`,
    `- 链接：${item?.url ?? ''}`,
    `- 状态：${item?.state ?? ''}`,
    `- 标签：${labels}`,
    `- 摘要：${summary}`,
    '',
    '请先阅读 issue/PR 全文和仓库现状，给出处理方案；未经我确认不要直接改代码或提交。',
  ].join('\n')
}

/** Locale key for a Host error code. */
export function errorMessageKey(code) {
  if (code === 'rate-limit') return 'githubOverviewRateLimit'
  if (code === 'timeout') return 'githubOverviewTimeout'
  if (code === 'gh-auth' || code === 'gh-unavailable') return 'githubOverviewError'
  if (code === 'host-unreachable' || code === 'HTTP_404') return 'githubOverviewHostError'
  return 'githubOverviewError'
}

/** Repository short name (owner/repo -> repo). */
export function repoName(repo) {
  const parts = String(repo ?? '').split('/')
  return parts.length === 2 ? parts[1] : ''
}
