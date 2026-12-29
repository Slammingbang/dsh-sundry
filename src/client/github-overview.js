// GitHub overview: left-sidebar panel entry, right-sidebar tab, page, detail and handoff.
import React from 'react'
import { NS } from './locales.js'
import { fetchOverviewDetail, fetchOverviewList } from './github-overview-api.js'
import {
  buildHandoffText, CATEGORY_ORDER, computeUnreadCount, errorMessageKey, filterCompletedItems, formatRelativeTime,
  groupByRepo, isUnreadItem, parseReadKeys, repoName, sortByDateDesc,
} from './github-overview-logic.js'

const h = React.createElement
const PANEL_KEY = 'dsh-sundry-github'
const RIGHT_TAB_ID = 'dsh-sundry.github-overview'
const RIGHT_TAB_KIND = 'dsh-sundry-github'
const READ_STORAGE_KEY = 'dsh-sundry:github-overview:read'
const LAST_SEEN_STORAGE_KEY = 'dsh-sundry:github-overview:last-seen'
const IGNORED_STORAGE_KEY = 'dsh-sundry:github-overview:ignored'
const NORMAL_INTERVAL_MS = 5 * 60 * 1000
const ERROR_INTERVAL_MS = 15 * 60 * 1000
const DETAIL_CACHE_TTL_MS = 2 * 60 * 1000
const LIST_PAGE_SIZE = 40
const COMPLETED_TYPE_OPTIONS = [
  ['all', 'githubOverviewFilterAll'],
  ['pr', 'githubOverviewFilterPr'],
  ['issue', 'githubOverviewFilterIssue'],
]
const COMPLETED_DATE_OPTIONS = [
  ['all', 'githubOverviewFilterAll'],
  ['7d', 'githubOverviewFilter7d'],
  ['30d', 'githubOverviewFilter30d'],
  ['90d', 'githubOverviewFilter90d'],
]
const STYLE_ID = 'dsh-sundry-github-style'

function readStorage(key) {
  try { return globalThis.localStorage?.getItem(key) ?? null } catch (error) { return null }
}

function writeStorage(key, value) {
  try { globalThis.localStorage?.setItem(key, value) } catch (error) { /* keep in memory */ }
}

function currentLang() {
  try { return /^zh/i.test(navigator.language || '') ? 'zh' : 'en' } catch (error) { return 'en' }
}

function format(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (whole, key) => (
    vars && Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : whole
  ))
}

function ensureStyles() {
  if (typeof document === 'undefined' || document.head == null) return
  if (document.getElementById(STYLE_ID) !== null) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.dataset.plugin = 'dsh-sundry'
  style.textContent = `
.dsu-gh-root{position:relative;height:100%;min-height:0;overflow:hidden;box-sizing:border-box;display:flex;flex-direction:column;padding:24px 28px 16px;color:var(--dsw-alias-label-primary);font-size:13px}
.dsu-gh-header{display:flex;align-items:center;gap:14px;margin-bottom:18px;min-width:0}
.dsu-gh-brand{width:44px;height:44px;border-radius:14px;flex:none;display:flex;align-items:center;justify-content:center;color:#4d6bfe;background:linear-gradient(145deg,rgba(77,107,254,.18),rgba(130,80,223,.10));border:1px solid rgba(77,107,254,.30);box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}
.dsu-gh-brand svg{width:23px;height:23px;display:block}
.dsu-gh-heading{min-width:0}
.dsu-gh-title{font-size:22px;font-weight:650;line-height:1.25;margin:0;letter-spacing:.01em}
.dsu-gh-sub{font-size:12px;color:var(--dsw-alias-label-secondary);margin:5px 0 0;line-height:1.5}
.dsu-gh-actions{margin-left:auto;display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end}
.dsu-gh-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid rgba(128,128,128,.30);background:rgba(128,128,128,.10);color:inherit;border-radius:9px;padding:7px 13px;font:inherit;font-size:12px;font-weight:500;line-height:1.2;white-space:nowrap;cursor:pointer;transition:background .15s,border-color .15s,transform .15s,opacity .15s}
.dsu-gh-btn:hover:not(:disabled){background:rgba(128,128,128,.20);border-color:rgba(128,128,128,.48)}
.dsu-gh-btn:active:not(:disabled){transform:translateY(1px)}
.dsu-gh-btn:disabled{opacity:.48;cursor:default}
.dsu-gh-btn--primary{background:#4d6bfe;border-color:#4d6bfe;color:#fff;box-shadow:0 5px 14px rgba(77,107,254,.28)}
.dsu-gh-btn--primary:hover:not(:disabled){background:#5b77ff;border-color:#5b77ff}
.dsu-gh-btn--danger{border-color:rgba(224,82,82,.36);color:#e05252}
.dsu-gh-btn--danger:hover:not(:disabled){background:rgba(224,82,82,.10);border-color:rgba(224,82,82,.55)}
.dsu-gh-banner{display:flex;align-items:flex-start;gap:8px;padding:9px 13px;border-radius:10px;font-size:12px;line-height:1.5;background:rgba(224,82,82,.10);border:1px solid rgba(224,82,82,.36);margin-bottom:12px}
.dsu-gh-categories{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:-4px 0 14px}
.dsu-gh-chip{border:1px solid rgba(128,128,128,.24);background:transparent;color:var(--dsw-alias-label-secondary);border-radius:999px;padding:4px 10px;font:inherit;font-size:11.5px;line-height:1.2;cursor:pointer;transition:background .15s,border-color .15s,color .15s}
.dsu-gh-chip:hover{background:rgba(128,128,128,.12);border-color:rgba(128,128,128,.4)}
.dsu-gh-chip.is-active{background:rgba(77,107,254,.14);border-color:rgba(77,107,254,.48);color:var(--dsw-alias-label-primary);font-weight:600}
.dsu-gh-filters{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:-6px 0 12px;font-size:11.5px}
.dsu-gh-filter-label{color:var(--dsw-alias-label-secondary);margin-left:4px}
.dsu-gh-filter-label:first-child{margin-left:0}
.dsu-gh-filter-count{color:var(--dsw-alias-label-secondary);margin-left:auto}
.dsu-gh-filters .dsu-gh-chip{padding:3px 8px;font-size:11px}
.dsu-gh-body{flex:1;min-height:0;display:flex;gap:18px}
.dsu-gh-list{flex:1;min-width:0;overflow:auto;display:flex;flex-direction:column;gap:18px;padding:2px 4px 10px 2px}
.dsu-gh-group{display:flex;flex-direction:column;gap:8px}
.dsu-gh-group-head{display:flex;align-items:center;gap:8px;padding:0 4px;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary)}
.dsu-gh-repo-mark{width:7px;height:7px;border-radius:50%;background:#4d6bfe;box-shadow:0 0 0 3px rgba(77,107,254,.13);flex:none}
.dsu-gh-count{height:17px;line-height:17px;padding:0 7px;border-radius:9px;background:rgba(128,128,128,.13);font-size:10.5px;font-weight:500}
.dsu-gh-row{display:flex;gap:12px;align-items:flex-start;padding:13px 15px;border:1px solid var(--dsw-alias-border-l1);border-radius:13px;background:var(--dsw-alias-bg-layer-2);cursor:pointer;transition:border-color .15s,background .15s,transform .15s,box-shadow .15s;content-visibility:auto;contain-intrinsic-size:auto 62px}
.dsu-gh-more{align-self:center;border:1px solid rgba(128,128,128,.3);background:rgba(128,128,128,.1);color:inherit;border-radius:9px;padding:7px 14px;font:inherit;font-size:12px;line-height:1.2;cursor:pointer}
.dsu-gh-more:hover{background:rgba(128,128,128,.2);border-color:rgba(128,128,128,.48)}
.dsu-gh-row:hover{border-color:rgba(77,107,254,.42);background:rgba(77,107,254,.055);transform:translateY(-1px);box-shadow:0 8px 22px rgba(0,0,0,.13)}
.dsu-gh-row.is-selected{border-color:rgba(77,107,254,.58);background:rgba(77,107,254,.10)}
.dsu-gh-type{width:28px;height:28px;border-radius:9px;flex:none;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;letter-spacing:.02em;margin-top:1px}
.dsu-gh-type--issue{color:#2da44e;background:rgba(45,164,78,.14);border:1px solid rgba(45,164,78,.28)}
.dsu-gh-type--pr{color:#8250df;background:rgba(130,80,223,.14);border:1px solid rgba(130,80,223,.28)}
.dsu-gh-row-main{flex:1;min-width:0}
.dsu-gh-row-top{display:flex;align-items:baseline;gap:9px;min-width:0}
.dsu-gh-key{flex:none;font-size:11px;color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Consolas,monospace}
.dsu-gh-row-title{min-width:0;font-size:13.5px;font-weight:560;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dsu-gh-meta{display:flex;align-items:center;gap:6px;margin-top:5px;flex-wrap:wrap}
.dsu-gh-tag{font-size:10.5px;line-height:16px;padding:1px 7px;border-radius:999px;background:rgba(128,128,128,.13);color:var(--dsw-alias-label-secondary)}
.dsu-gh-tag--review{background:rgba(130,80,223,.14);color:var(--dsw-alias-label-primary)}
.dsu-gh-tag--new{background:rgba(45,164,78,.13);color:var(--dsw-alias-label-primary)}
.dsu-gh-time{font-size:11px;color:var(--dsw-alias-label-secondary)}
.dsu-gh-unread{width:8px;height:8px;border-radius:50%;background:#4d6bfe;flex:none;margin-top:8px;box-shadow:0 0 0 3px rgba(77,107,254,.14)}
.dsu-gh-detail{position:relative;width:420px;height:100%;flex:none;max-height:100%;overflow:hidden;display:flex;flex-direction:column;gap:10px;padding:16px 18px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-2);box-shadow:0 12px 30px rgba(0,0,0,.12)}
.dsu-gh-detail-scroll{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:11px;padding-right:2px}
.dsu-gh-detail-head{display:flex;align-items:flex-start;gap:8px;flex:none}
.dsu-gh-detail-heading{min-width:0;flex:1}
.dsu-gh-back{flex:none;border:1px solid rgba(128,128,128,.26);background:rgba(128,128,128,.08);color:inherit;border-radius:8px;padding:5px 9px;font:inherit;font-size:11.5px;line-height:1.2;cursor:pointer;white-space:nowrap}
.dsu-gh-back:hover{background:rgba(128,128,128,.16);border-color:rgba(128,128,128,.4)}
.dsu-gh-detail-key{font-size:11.5px;color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Consolas,monospace}
.dsu-gh-detail-title{font-size:17px;font-weight:650;line-height:1.4;margin:3px 0 0}
.dsu-gh-detail-close{margin-left:auto;border:none;background:transparent;color:inherit;font-size:17px;line-height:1;cursor:pointer;padding:3px 5px;opacity:.65;border-radius:6px}
.dsu-gh-detail-close:hover{opacity:1;background:rgba(128,128,128,.14)}
.dsu-gh-meta-grid{display:grid;grid-template-columns:74px 1fr;gap:5px 10px;font-size:12px;line-height:1.5}
.dsu-gh-meta-label{color:var(--dsw-alias-label-secondary)}
.dsu-gh-section{font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--dsw-alias-label-secondary);margin-top:5px}
.dsu-gh-pre{white-space:pre-wrap;word-break:break-word;font:inherit;font-size:12.5px;line-height:1.65;margin:0;padding:10px 12px;border-radius:10px;background:rgba(128,128,128,.08);max-height:300px;overflow:auto}
.dsu-gh-comments{display:flex;flex-direction:column;gap:8px}
.dsu-gh-comment{border-top:1px solid rgba(128,128,128,.16);padding-top:8px;display:flex;flex-direction:column;gap:3px}
.dsu-gh-comment-head{display:flex;gap:8px;align-items:baseline;font-size:11.5px;color:var(--dsw-alias-label-secondary)}
.dsu-gh-actions-bar{position:sticky;bottom:0;z-index:2;flex:none;margin-top:2px;padding:10px 0 2px;display:flex;gap:8px;flex-wrap:wrap;border-top:1px solid rgba(128,128,128,.16);background:var(--dsw-alias-bg-layer-2)}
.dsu-gh-empty{flex:1;min-height:240px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;color:var(--dsw-alias-label-secondary);text-align:center}
.dsu-gh-empty-icon{width:58px;height:58px;border-radius:18px;display:flex;align-items:center;justify-content:center;color:#4d6bfe;background:linear-gradient(145deg,rgba(77,107,254,.14),rgba(130,80,223,.08));border:1px solid rgba(77,107,254,.24)}
.dsu-gh-empty-icon svg{width:28px;height:28px;display:block}
.dsu-gh-empty-title{font-size:14px;font-weight:600;color:var(--dsw-alias-label-primary)}
.dsu-gh-loading{padding:22px;color:var(--dsw-alias-label-secondary);font-size:12.5px}
.dsu-gh-notice{position:absolute;right:24px;bottom:18px;max-width:380px;padding:9px 13px;border-radius:10px;font-size:12px;line-height:1.5;background:rgba(45,164,78,.14);border:1px solid rgba(45,164,78,.42);color:var(--dsw-alias-label-primary);box-shadow:0 10px 28px rgba(0,0,0,.18);z-index:5;cursor:pointer}
.dsu-gh-notice.is-error{background:rgba(224,82,82,.12);border-color:rgba(224,82,82,.42)}
.dsu-gh-nav-icon{position:relative;display:flex;align-items:center;justify-content:center;width:100%;height:100%;color:inherit}
.dsu-gh-nav-icon svg{display:block}
.dsu-gh-nav-dot{position:absolute;top:-1px;right:-1px;width:6px;height:6px;border-radius:50%;background:#4d6bfe;box-shadow:0 0 0 2px var(--dsw-alias-bg-layer-2)}
.dsu-gh-nav-badge{font-size:10px;line-height:16px;height:16px;min-width:16px;padding:0 5px;border-radius:9px;background:#4d6bfe;color:#fff;font-weight:600;text-align:center;box-sizing:border-box}
.dsu-gh-root--side{height:100%;max-height:100%;min-height:0;padding:16px 16px 10px}
.dsu-gh-root--side .dsu-gh-brand{width:34px;height:34px;border-radius:11px}
.dsu-gh-root--side .dsu-gh-title{font-size:18px}
.dsu-gh-root--side .dsu-gh-body{flex:1;min-height:0;overflow:hidden;flex-direction:column;gap:10px}
.dsu-gh-root--side .dsu-gh-list.is-hidden{display:none}
.dsu-gh-root--side .dsu-gh-detail{width:auto;flex:1;height:100%;min-height:0;border:none;box-shadow:none;background:transparent;padding:0}
.dsu-gh-root--side .dsu-gh-actions-bar{background:var(--dsw-alias-bg-layer-2);padding:10px 12px;display:flex;flex-wrap:wrap;gap:6px;position:sticky;bottom:0;border-radius:10px;margin:0 2px;box-sizing:border-box}
.dsu-gh-root--side .dsu-gh-actions-bar .dsu-gh-btn{width:auto;flex:0 0 auto;padding:5px 9px;font-size:11px;line-height:1.15;border-radius:7px}
@media (max-width:1100px){.dsu-gh-detail{width:360px}}
@media (max-width:900px){.dsu-gh-body{flex-direction:column}.dsu-gh-detail{width:auto;max-height:52%}}
`
  document.head.appendChild(style)
}

function GitHubMark({ size = 16, className }) {
  return h('svg', {
    viewBox: '0 0 16 16', 'aria-hidden': true, focusable: false,
    className, width: size, height: size, fill: 'currentColor',
  }, h('path', {
    d: 'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.03 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.012 8.012 0 0 0 16 8c0-4.42-3.58-8-8-8Z',
  }))
}

function reasonLabel(t, reason) {
  if (reason === 'review_requested') return t('githubOverviewReasonReview')
  if (reason === 'assigned') return t('githubOverviewReasonAssigned')
  if (reason === 'authored') return t('githubOverviewReasonAuthored')
  if (reason === 'replied') return t('githubOverviewReasonReplied')
  if (reason === 'involved') return t('githubOverviewReasonInvolved')
  if (reason === 'new_issue') return t('githubOverviewReasonNew')
  if (reason === 'completed') return t('githubOverviewReasonCompleted')
  return t('githubOverviewReasonMention')
}

function categoryLabel(t, category) {
  if (category === 'all') return t('githubOverviewCategoryAll')
  if (category === 'review_requested') return t('githubOverviewCategoryReview')
  if (category === 'assigned') return t('githubOverviewCategoryAssigned')
  if (category === 'authored') return t('githubOverviewCategoryAuthored')
  if (category === 'replied') return t('githubOverviewCategoryReplied')
  if (category === 'involved') return t('githubOverviewCategoryInvolved')
  if (category === 'new_issue') return t('githubOverviewCategoryNew')
  if (category === 'completed') return t('githubOverviewCategoryCompleted')
  if (category === 'ignored') return t('githubOverviewCategoryIgnored')
  return t('githubOverviewCategoryMention')
}

function useStore(store) {
  return React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
}

function createStore() {
  let state = {
    loading: false,
    data: null,
    error: null,
    readKeys: new Set(),
    ignoredKeys: new Set(),
    lastSeenAt: null,
    category: 'all',
    detail: { key: null, item: null, loading: false, error: null, data: null, fetchedAt: null },
    notice: null,
  }
  const listeners = new Set()
  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    set(patch) {
      state = { ...state, ...patch }
      for (const listener of listeners) listener()
    },
  }
}

function isFreshDetail(detail) {
  return detail?.data?.ok === true
    && typeof detail.fetchedAt === 'number'
    && Date.now() - detail.fetchedAt < DETAIL_CACHE_TTL_MS
}

/**
 * Create the feature runtime. `apply()` is called on plugin install and whenever
 * the settings switch flips; it owns the left/right sidebar registrations and
 * the polling timer.
 */
export function createGithubOverviewRuntime({ ctx, translate, getEnabled, getShowLeft = getEnabled, getShowRight = getEnabled }) {
  const store = createStore()
  const readKeys = new Set(parseReadKeys(readStorage(READ_STORAGE_KEY)))
  const ignoredKeys = new Set(parseReadKeys(readStorage(IGNORED_STORAGE_KEY)))
  let lastSeenAt = readStorage(LAST_SEEN_STORAGE_KEY)
  store.set({ readKeys, ignoredKeys, lastSeenAt })

  let active = false
  let disposed = false
  let timer = null
  let inflight = null
  let noticeTimer = null
  let slotDisposers = []

  function setNotice(key, ok = true, ms = 4000) {
    if (noticeTimer !== null) clearTimeout(noticeTimer)
    store.set({ notice: { key, ok } })
    noticeTimer = setTimeout(() => {
      noticeTimer = null
      if (!disposed) store.set({ notice: null })
    }, ms)
  }

  function persistReads(next) {
    writeStorage(READ_STORAGE_KEY, JSON.stringify([...next]))
  }

  function markRead(key) {
    if (typeof key !== 'string' || key === '') return
    const current = store.getSnapshot().readKeys
    if (current.has(key)) return
    const next = new Set(current)
    next.add(key)
    const bounded = next.size > 2000 ? new Set([...next].slice(-2000)) : next
    persistReads(bounded)
    store.set({ readKeys: bounded })
  }

  function markAllRead() {
    const snapshot = store.getSnapshot()
    const items = (snapshot.data?.items ?? []).filter(item => (
      !snapshot.ignoredKeys.has(item.key)
      && !(Array.isArray(item.reasons) && item.reasons.includes('completed'))
    ))
    const next = new Set(snapshot.readKeys)
    for (const item of items) if (typeof item?.key === 'string') next.add(item.key)
    persistReads(next)
    lastSeenAt = new Date().toISOString()
    writeStorage(LAST_SEEN_STORAGE_KEY, lastSeenAt)
    store.set({ readKeys: next, lastSeenAt })
    setNotice('githubOverviewAllRead', true)
  }

  function persistIgnored(next) {
    writeStorage(IGNORED_STORAGE_KEY, JSON.stringify([...next]))
  }

  function ignoreItem(item) {
    if (item === null || typeof item !== 'object' || typeof item.key !== 'string') return
    const next = new Set(store.getSnapshot().ignoredKeys)
    next.add(item.key)
    const bounded = next.size > 2000 ? new Set([...next].slice(-2000)) : next
    persistIgnored(bounded)
    store.set({ ignoredKeys: bounded })
    closeDetail()
    setNotice('githubOverviewIgnored', true)
  }

  function unignoreItem(item) {
    if (item === null || typeof item !== 'object' || typeof item.key !== 'string') return
    const next = new Set(store.getSnapshot().ignoredKeys)
    next.delete(item.key)
    persistIgnored(next)
    store.set({ ignoredKeys: next })
    if (store.getSnapshot().category === 'ignored') closeDetail()
    setNotice('githubOverviewUnignored', true)
  }

  function arm(delay) {
    if (timer !== null) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      if (!active || disposed) return
      if (typeof document !== 'undefined' && document.hidden) return
      void refresh(false)
    }, delay)
  }

  async function refresh(force) {
    if (!getEnabled() || disposed) return null
    if (inflight !== null) return inflight
    store.set({ loading: true, error: null })
    inflight = (async () => {
      const body = await fetchOverviewList({ force })
      if (disposed || !active) return body
      const ok = body?.ok === true
      store.set({
        loading: false,
        data: body?.items !== undefined ? body : store.getSnapshot().data,
        error: ok ? null : (body?.error ?? 'gh-unavailable'),
      })
      arm(ok && body?.stale !== true ? NORMAL_INTERVAL_MS : ERROR_INTERVAL_MS)
      return body
    })().finally(() => { inflight = null })
    return inflight
  }

  async function loadDetail(item) {
    if (item === null || typeof item !== 'object') return null
    const previous = store.getSnapshot().detail
    if (previous.key === item.key && isFreshDetail(previous)) return previous.data
    const sameItem = previous.key === item.key
    store.set({
      detail: {
        key: item.key, item, loading: true, error: null,
        data: sameItem ? previous.data : null,
        fetchedAt: sameItem ? previous.fetchedAt : null,
      },
    })
    const requestedKey = item.key
    const body = await fetchOverviewDetail({ repo: item.repo, number: item.number, type: item.type })
    if (disposed) return body
    if (store.getSnapshot().detail.key !== requestedKey) return body
    store.set({
      detail: {
        key: requestedKey, item, loading: false,
        error: body?.ok === true ? null : (body?.error ?? 'gh-unavailable'),
        data: body?.ok === true ? body : null,
        fetchedAt: body?.ok === true ? Date.now() : null,
      },
    })
    return body
  }

  function selectItem(item) {
    markRead(item?.key)
    void loadDetail(item)
  }

  function closeDetail() {
    store.set({ detail: { key: null, item: null, loading: false, error: null, data: null, fetchedAt: null } })
  }

  async function ensureDetail(item) {
    const current = store.getSnapshot().detail
    if (current.key === item.key && isFreshDetail(current)) return current.data
    const loaded = await loadDetail(item)
    return loaded?.ok === true ? loaded : null
  }

  function currentSessionSummary() {
    try {
      const list = ctx.sessions.list.getSnapshot()
      return Object.values(list.byId ?? {}).find(row => (row.retainedBy?.mainView ?? 0) > 0)
    } catch (error) {
      return undefined
    }
  }

  function pickWorkspace(item) {
    let items = []
    try { items = ctx.workspaces.list.getSnapshot().items ?? [] } catch (error) { return undefined }
    if (items.length === 0) return undefined
    const current = currentSessionSummary()
    const currentPath = current?.cwd
    if (typeof currentPath === 'string' && currentPath !== '') {
      const found = items.find(workspace => workspace.path === currentPath)
      if (found !== undefined) return found.workspaceId
    }
    const name = repoName(item?.repo).toLowerCase()
    if (name !== '') {
      const found = items.find((workspace) => {
        const title = String(workspace.title ?? '').toLowerCase()
        const path = String(workspace.path ?? '').toLowerCase()
        return title.includes(name) || path.endsWith('\\' + name) || path.endsWith('/' + name)
      })
      if (found !== undefined) return found.workspaceId
    }
    let best = null
    let bestTime = Number.NEGATIVE_INFINITY
    try {
      const sessions = ctx.sessions.list.getSnapshot().byId ?? {}
      for (const workspace of items) {
        let latest = Number.NEGATIVE_INFINITY
        for (const id of workspace.sessionIds ?? []) {
          const row = sessions[id]
          if (row !== undefined) latest = Math.max(latest, row.updatedAt ?? 0)
        }
        if (latest === Number.NEGATIVE_INFINITY) latest = Date.parse(workspace.createdAt ?? '') || 0
        if (latest > bestTime) { bestTime = latest; best = workspace }
      }
    } catch (error) { /* fall through */ }
    return best?.workspaceId
  }

  async function copyText(text) {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        return true
      }
    } catch (error) { /* fall through */ }
    return false
  }

  async function copyLink(item) {
    if (item === null || typeof item !== 'object' || typeof item.url !== 'string' || item.url === '') return
    const copied = await copyText(item.url)
    setNotice(copied ? 'githubOverviewLinkCopied' : 'githubOverviewCopyFailed', copied)
  }

  async function handoffCurrent(item) {
    if (item === null || typeof item !== 'object') return
    const detail = await ensureDetail(item)
    const text = buildHandoffText(item, detail?.body ?? '')
    let binding
    try {
      const summary = currentSessionSummary()
      if (summary !== undefined) binding = ctx.sessions.binding(summary.id)
    } catch (error) { binding = undefined }
    if (binding !== undefined) {
      try {
        const input = ctx.conversation.input.for(binding.ctx)
        let next = text
        try {
          const existing = input.state.getSnapshot().draft
          if (typeof existing === 'string' && existing.trim() !== '') next = `${existing}\n\n${text}`
        } catch (error) { /* existing draft unknown: replace */ }
        input.setDraft(next)
        closePanel()
        setTimeout(() => { try { input.focus() } catch (error) { /* input gone */ } }, 60)
        return
      } catch (error) { /* fall through to clipboard */ }
    }
    const copied = await copyText(text)
    setNotice(copied ? 'githubOverviewCopied' : 'githubOverviewCopyFailed', copied)
  }

  async function handoffNew(item) {
    if (item === null || typeof item !== 'object') return
    const detail = await ensureDetail(item)
    const text = buildHandoffText(item, detail?.body ?? '')
    const workspaceId = pickWorkspace(item)
    if (workspaceId === undefined) {
      const copied = await copyText(text)
      setNotice(copied ? 'githubOverviewNoWorkspace' : 'githubOverviewCopyFailed', copied)
      return
    }
    try {
      ctx.uiWorkspace.startSession(workspaceId, { prompt: text, whenDraftExists: 'append' })
      setNotice('githubOverviewHandoffNewDone', true)
    } catch (error) {
      const copied = await copyText(text)
      setNotice(copied ? 'githubOverviewCopied' : 'githubOverviewCopyFailed', copied)
    }
  }

  function openPanel() {
    try { ctx.layout.selectPanel(PANEL_KEY) } catch (error) {
      console.warn('[dsh-sundry] github overview panel unavailable:', error)
    }
  }

  function closePanel() {
    try { ctx.layout.selectPanel(null) } catch (error) { /* layout may be gone */ }
  }

  function openRightTab() {
    try { ctx.layout.selectPanel(null) } catch (error) { /* ignore */ }
    setTimeout(() => {
      try { ctx.sidebarRight.openTab(RIGHT_TAB_KIND) } catch (error) { /* no mounted session */ }
    }, 0)
  }

  function unreadCountOf(snapshot) {
    const items = snapshot.data?.items ?? []
    const ignoredKeys = snapshot.ignoredKeys
    const readKeys = snapshot.readKeys
    const lastSeenAt = snapshot.lastSeenAt
    let count = 0
    for (const item of items) {
      if (ignoredKeys?.has(item.key)) continue
      if (isUnreadItem(item, { readKeys, lastSeenAt })) count += 1
    }
    return count
  }

  const SidebarIcon = (props) => {
    const snapshot = useStore(store)
    const count = React.useMemo(() => unreadCountOf(snapshot), [
      snapshot.data, snapshot.ignoredKeys, snapshot.readKeys, snapshot.lastSeenAt,
    ])
    return h('span', { className: 'dsu-gh-nav-icon' }, [
      h(GitHubMark, { key: 'mark', size: props?.size ?? 16 }),
      count > 0 ? h('span', { key: 'dot', className: 'dsu-gh-nav-dot' }) : null,
    ])
  }

  const SidebarTrailing = (props) => {
    const snapshot = useStore(store)
    const count = React.useMemo(() => unreadCountOf(snapshot), [
      snapshot.data, snapshot.ignoredKeys, snapshot.readKeys, snapshot.lastSeenAt,
    ])
    if (props?.wide !== true || count <= 0) return null
    return h('span', { className: 'dsu-gh-nav-badge' }, count > 99 ? '99+' : String(count))
  }

  function DetailPane({ t, snapshot, surface, onClose }) {
    const detail = snapshot.detail
    const item = detail.data?.item ?? detail.item
    if (item === null || item === undefined) return null
    const body = detail.data?.body ?? ''
    const comments = Array.isArray(detail.data?.comments) ? detail.data.comments : []
    const ignored = snapshot.ignoredKeys?.has(item.key) === true
    return h('aside', { className: 'dsu-gh-detail', style: { height: '100%', maxHeight: '100%', minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' } }, [
      h('div', { key: 'head', className: 'dsu-gh-detail-head' }, [
        h('div', { key: 'heading', className: 'dsu-gh-detail-heading' }, [
          h('div', { key: 'key', className: 'dsu-gh-detail-key' }, `${item.repo}#${item.number}`),
          h('h3', { key: 'title', className: 'dsu-gh-detail-title' }, item.title),
        ]),
        surface === 'right' ? null : h('button', { key: 'close', type: 'button', className: 'dsu-gh-detail-close', title: t('githubOverviewClose'), onClick: closeDetail }, '×'),
      ]),
      h('div', { key: 'scroll', className: 'dsu-gh-detail-scroll', style: { flex: 1, minHeight: 0, overflowY: 'auto' } }, [
        h('div', { key: 'meta', className: 'dsu-gh-meta-grid' }, [          h('span', { key: 'state-l', className: 'dsu-gh-meta-label' }, t('githubOverviewState')),
          h('span', { key: 'state-v' }, item.state || 'open'),
          h('span', { key: 'type-l', className: 'dsu-gh-meta-label' }, t('githubOverviewType')),
          h('span', { key: 'type-v' }, item.type === 'pr' ? 'PR' : 'Issue'),
          h('span', { key: 'author-l', className: 'dsu-gh-meta-label' }, t('githubOverviewAuthor')),
          h('span', { key: 'author-v' }, item.author || '—'),
          h('span', { key: 'labels-l', className: 'dsu-gh-meta-label' }, t('githubOverviewLabels')),
          h('span', { key: 'labels-v' }, item.labels?.length ? item.labels.join(', ') : '—'),
          h('span', { key: 'updated-l', className: 'dsu-gh-meta-label' }, t('githubOverviewUpdated')),
          h('span', { key: 'updated-v' }, formatRelativeTime(item.updatedAt, Date.now(), currentLang()) || '—'),
        ]),
        detail.loading && detail.data === null
          ? h('p', { key: 'loading', className: 'dsu-gh-loading' }, t('githubOverviewDetailLoading'))
          : null,
        detail.error !== null
          ? h('p', { key: 'error', className: 'dsu-gh-banner', style: { marginBottom: 0 } }, t(errorMessageKey(detail.error)))
          : null,
        h('div', { key: 'body', style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, [
          h('div', { key: 'label', className: 'dsu-gh-section' }, t('githubOverviewBody')),
          h('pre', { key: 'text', className: 'dsu-gh-pre' }, body.trim() === '' ? t('githubOverviewNoBody') : body),
        ]),
        h('div', { key: 'comments', className: 'dsu-gh-comments' }, [
          h('div', { key: 'label', className: 'dsu-gh-section' }, format(t('githubOverviewComments'), { n: comments.length })),
          ...(comments.length === 0
            ? [h('p', { key: 'none', className: 'dsu-gh-time', style: { margin: 0 } }, t('githubOverviewNoComments'))]
            : comments.map((comment, index) => h('div', { key: `c-${index}`, className: 'dsu-gh-comment' }, [
                h('div', { key: 'head', className: 'dsu-gh-comment-head' }, [
                  h('strong', { key: 'author' }, comment.author || '—'),
                  h('span', { key: 'time' }, formatRelativeTime(comment.createdAt, Date.now(), currentLang())),
                ]),
                h('p', { key: 'body', className: 'dsu-gh-pre', style: { fontSize: '12px', padding: '6px 8px' } }, comment.body),
              ]))),
        ]),
      ]),
      h('div', { key: 'actions', className: 'dsu-gh-actions-bar', style: { flex: 'none', background: 'var(--dsw-alias-bg-layer-2)' } }, [
        ...(surface === 'right' ? [h('button', { key: 'back2', type: 'button', className: 'dsu-gh-btn', onClick: closeDetail }, t('githubOverviewBackToList'))] : []),
        h('button', { key: 'current', type: 'button', className: 'dsu-gh-btn dsu-gh-btn--primary', onClick: () => { void handoffCurrent(item) } }, t('githubOverviewHandoffCurrent')),
        h('button', { key: 'new', type: 'button', className: 'dsu-gh-btn', onClick: () => { void handoffNew(item) } }, t('githubOverviewHandoffNew')),
        h('a', { key: 'open', href: item.url, target: '_blank', rel: 'noreferrer', className: 'dsu-gh-btn', style: { textDecoration: 'none' } }, t('githubOverviewOpenGithub')),
        h('button', { key: 'copy', type: 'button', className: 'dsu-gh-btn', onClick: () => { void copyLink(item) } }, t('githubOverviewCopyLink')),
        h('button', {
          key: 'ignore', type: 'button',
          className: `dsu-gh-btn${ignored ? '' : ' dsu-gh-btn--danger'}`,
          onClick: () => { if (ignored) unignoreItem(item); else ignoreItem(item) },
        }, ignored ? t('githubOverviewUnignore') : t('githubOverviewIgnore')),
      ]),
    ])
  }

  const Page = (props) => {
    const snapshot = useStore(store)
    const t = typeof props?.t === 'function' ? props.t : translate
    const surface = props?.surface === 'right' ? 'right' : 'main'
    const onClose = typeof props?.onClose === 'function' ? props.onClose : closePanel
    const [visibleLimit, setVisibleLimit] = React.useState(LIST_PAGE_SIZE)
    const [completedType, setCompletedType] = React.useState('all')
    const [completedRange, setCompletedRange] = React.useState('7d')
    const activeCategory = snapshot.category ?? 'all'
    React.useEffect(() => {
      void refresh(false)
    }, [])
    React.useEffect(() => {
      setVisibleLimit(LIST_PAGE_SIZE)
    }, [activeCategory, completedType, completedRange])
    const derived = React.useMemo(() => {
      const items = snapshot.data?.items ?? []
      const ignoredKeys = snapshot.ignoredKeys ?? new Set()
      const nonIgnoredItems = []
      const completedItems = []
      const categoryCounts = Object.create(null)
      let ignoredCount = 0
      for (const item of items) {
        if (ignoredKeys.has(item.key)) {
          ignoredCount += 1
          continue
        }
        const reasons = Array.isArray(item.reasons) ? item.reasons : []
        if (reasons.includes('completed')) {
          completedItems.push(item)
          continue
        }
        nonIgnoredItems.push(item)
        categoryCounts.all = (categoryCounts.all ?? 0) + 1
        for (const reason of reasons) {
          categoryCounts[reason] = (categoryCounts[reason] ?? 0) + 1
        }
      }
      categoryCounts.completed = completedItems.length
      categoryCounts.ignored = ignoredCount
      const completedList = sortByDateDesc(completedItems)
      const completedFiltered = filterCompletedItems(completedList, completedType, completedRange)
      const visibleItems = activeCategory === 'ignored'
        ? items.filter(item => ignoredKeys.has(item.key))
        : activeCategory === 'completed'
          ? completedFiltered
          : (activeCategory === 'all'
              ? nonIgnoredItems
              : nonIgnoredItems.filter(item => Array.isArray(item.reasons) && item.reasons.includes(activeCategory)))
      return {
        items, ignoredKeys, nonIgnoredItems, completedItems, activeCategory, visibleItems,
        groups: activeCategory === 'completed' ? [] : groupByRepo(visibleItems),
        categoryCounts,
        unread: computeUnreadCount(nonIgnoredItems, {
          readKeys: snapshot.readKeys, lastSeenAt: snapshot.lastSeenAt,
        }),
      }
    }, [snapshot.data, snapshot.ignoredKeys, snapshot.category, snapshot.readKeys, snapshot.lastSeenAt, completedType, completedRange])
    const { items, ignoredKeys, nonIgnoredItems, completedItems, visibleItems, groups, categoryCounts, unread } = derived
    const shownGroups = React.useMemo(() => {
      if (activeCategory === 'completed') return []
      let remaining = visibleLimit
      const out = []
      for (const group of groups) {
        if (remaining <= 0) break
        const slice = group.items.slice(0, remaining)
        out.push({ repo: group.repo, total: group.items.length, items: slice })
        remaining -= slice.length
      }
      return out
    }, [activeCategory, groups, visibleLimit])
    const lang = currentLang()
    const renderRow = (item) => {
      const selected = snapshot.detail.key === item.key
      const unreadItem = isUnreadItem(item, { readKeys: snapshot.readKeys, lastSeenAt: snapshot.lastSeenAt })
      return h('div', {
        key: item.key,
        className: `dsu-gh-row${selected ? ' is-selected' : ''}`,
        role: 'button',
        tabIndex: 0,
        onClick: () => selectItem(item),
        onKeyDown: (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectItem(item) } },
      }, [
        h('div', { key: 'icon', className: `dsu-gh-type dsu-gh-type--${item.type === 'pr' ? 'pr' : 'issue'}` }, item.type === 'pr' ? 'PR' : 'I'),
        h('div', { key: 'main', className: 'dsu-gh-row-main' }, [
          h('div', { key: 'top', className: 'dsu-gh-row-top' }, [
            h('span', { key: 'key', className: 'dsu-gh-key' }, `${item.repo}#${item.number}`),
            h('span', { key: 'title', className: 'dsu-gh-row-title' }, item.title),
          ]),
          h('div', { key: 'meta', className: 'dsu-gh-meta' }, [
            ...(item.reasons ?? []).map(reason => h('span', {
              key: reason,
              className: `dsu-gh-tag${reason === 'review_requested' ? ' dsu-gh-tag--review' : reason === 'new_issue' ? ' dsu-gh-tag--new' : ''}`,
            }, reasonLabel(t, reason))),
            h('span', { key: 'time', className: 'dsu-gh-time' }, formatRelativeTime(item.updatedAt, Date.now(), lang)),
          ]),
        ]),
        unreadItem ? h('span', { key: 'dot', className: 'dsu-gh-unread', title: t('githubOverviewUnread') }) : null,
      ])
    }
    const fetchedAt = snapshot.data?.fetchedAt
    const login = snapshot.data?.login
    const subtitleParts = [t('githubOverviewSubtitle')]
    if (typeof login === 'string' && login !== '') subtitleParts.push(format(t('githubOverviewLoginLabel'), { login }))
    subtitleParts.push(fetchedAt
      ? format(t('githubOverviewLastUpdated'), { time: formatRelativeTime(fetchedAt, Date.now(), lang) })
      : t('githubOverviewNever'))
    const detailOpen = snapshot.detail.key !== null
    const detailOnly = surface === 'right' && detailOpen
    return h('div', {
      className: `dsu-gh-root${surface === 'right' ? ' dsu-gh-root--side' : ''}`,
      style: { height: '100%', maxHeight: '100%', minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' },
    }, [
      detailOnly ? null : h('div', { key: 'header', className: 'dsu-gh-header' }, [
        h('div', { key: 'brand', className: 'dsu-gh-brand' }, h(GitHubMark)),
        h('div', { key: 'titles', className: 'dsu-gh-heading' }, [
          h('h2', { key: 'title', className: 'dsu-gh-title' }, t('githubOverviewTitle')),
          h('p', { key: 'subtitle', className: 'dsu-gh-sub' }, subtitleParts.join(' · ')),
        ]),
        h('div', { key: 'actions', className: 'dsu-gh-actions' }, [
          h('button', {
            key: 'refresh', type: 'button',
            className: 'dsu-gh-btn',
            disabled: snapshot.loading,
            onClick: () => { void refresh(true) },
          }, snapshot.loading ? t('githubOverviewRefreshing') : t('githubOverviewRefresh')),
          h('button', {
            key: 'read', type: 'button', className: 'dsu-gh-btn',
            disabled: nonIgnoredItems.length === 0,
            onClick: markAllRead,
          }, unread > 0 ? format(t('githubOverviewMarkAllReadCount'), { n: unread }) : t('githubOverviewMarkAllRead')),
          surface === 'main' && (nonIgnoredItems.length > 0 || completedItems.length > 0) && getShowRight()
            ? h('button', { key: 'right', type: 'button', className: 'dsu-gh-btn', title: t('githubOverviewOpenRight'), onClick: openRightTab }, t('githubOverviewOpenRight'))
            : null,
          surface === 'main'
            ? h('button', { key: 'back', type: 'button', className: 'dsu-gh-btn', onClick: onClose }, t('githubOverviewBack'))
            : null,
        ]),
      ]),
      detailOnly ? null : h('div', { key: 'categories', className: 'dsu-gh-categories' }, [...CATEGORY_ORDER, 'ignored'].map(category => h('button', {
        key: category, type: 'button',
        className: `dsu-gh-chip${activeCategory === category ? ' is-active' : ''}`,
        onClick: () => store.set({ category }),
      }, category === 'completed' ? categoryLabel(t, category) : `${categoryLabel(t, category)} ${categoryCounts[category] ?? 0}`))),
      detailOnly || activeCategory !== 'completed'
        ? null
        : h('div', { key: 'completed-filters', className: 'dsu-gh-filters' }, [
            h('span', { key: 'type-label', className: 'dsu-gh-filter-label' }, t('githubOverviewFilterType')),
            ...COMPLETED_TYPE_OPTIONS.map(([value, labelKey]) => h('button', {
              key: `type-${value}`, type: 'button',
              className: `dsu-gh-chip${completedType === value ? ' is-active' : ''}`,
              onClick: () => setCompletedType(value),
            }, t(labelKey))),
            h('span', { key: 'date-label', className: 'dsu-gh-filter-label' }, t('githubOverviewFilterDate')),
            ...COMPLETED_DATE_OPTIONS.map(([value, labelKey]) => h('button', {
              key: `date-${value}`, type: 'button',
              className: `dsu-gh-chip${completedRange === value ? ' is-active' : ''}`,
              onClick: () => setCompletedRange(value),
            }, t(labelKey))),
            h('span', { key: 'count', className: 'dsu-gh-filter-count' }, format(t('githubOverviewFilterCount'), { n: visibleItems.length })),
          ]),
      detailOnly || snapshot.error === null
        ? null
        : h('div', { key: 'banner', className: 'dsu-gh-banner' }, snapshot.data?.stale === true
          ? `${t('githubOverviewStale')} · ${t(errorMessageKey(snapshot.error))}`
          : t(errorMessageKey(snapshot.error))),
      h('div', { key: 'body', className: 'dsu-gh-body', style: { flex: 1, minHeight: 0, overflow: 'hidden' } }, [
        h('div', { key: 'list', className: `dsu-gh-list${surface === 'right' && detailOpen ? ' is-hidden' : ''}` },
          visibleItems.length === 0
            ? (snapshot.loading
                ? h('div', { key: 'loading', className: 'dsu-gh-loading' }, t('githubOverviewLoading'))
                : h('div', { key: 'empty', className: 'dsu-gh-empty' }, [
                    h('div', { key: 'icon', className: 'dsu-gh-empty-icon' }, h(GitHubMark, { size: 28 })),
                    h('div', { key: 'title', className: 'dsu-gh-empty-title' }, items.length === 0 ? t('githubOverviewEmpty') : activeCategory === 'completed' && completedItems.length > 0 ? t('githubOverviewFilterEmpty') : t('githubOverviewCategoryEmpty')),
                    h('div', { key: 'hint' }, t('githubOverviewEmptyHint')),
                  ]))
            : [
                activeCategory === 'completed'
                  ? h('section', { key: 'completed', className: 'dsu-gh-group' }, visibleItems.slice(0, visibleLimit).map(renderRow))
                  : shownGroups.map(group => h('section', { key: group.repo, className: 'dsu-gh-group' }, [
                      h('div', { key: 'head', className: 'dsu-gh-group-head' }, [
                        h('span', { key: 'mark', className: 'dsu-gh-repo-mark' }),
                        h('span', { key: 'name' }, group.repo),
                        h('span', { key: 'count', className: 'dsu-gh-count' }, String(group.total)),
                      ]),
                      ...group.items.map(renderRow),
                    ])),
                visibleItems.length > visibleLimit
                  ? h('button', {
                      key: 'more', type: 'button', className: 'dsu-gh-more',
                      onClick: () => setVisibleLimit(limit => limit + LIST_PAGE_SIZE),
                    }, format(t('githubOverviewLoadMore'), { n: visibleItems.length - visibleLimit }))
                  : null,
              ]),
        detailOpen ? h(DetailPane, { key: 'detail', t, snapshot, surface, onClose }) : null,
      ]),
      snapshot.notice !== null
        ? h('div', { key: 'notice', className: `dsu-gh-notice${snapshot.notice.ok ? '' : ' is-error'}`, onClick: () => store.set({ notice: null }) }, t(snapshot.notice.key))
        : null,
    ])
  }

  const RightTabBody = (props) => {
    const info = typeof props?.useTabInfo === 'function' ? props.useTabInfo() : undefined
    const close = () => {
      try { info?.tab?.actions?.close() } catch (error) { /* tab gone */ }
    }
    return h(Page, { ...props, surface: 'right', onClose: close })
  }

  const GuideIcon = (props) => h(GitHubMark, { size: props?.size ?? 16 })

  function registerSlots() {
    const disposers = []
    if (getShowLeft()) {
      try {
        disposers.push(ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: PANEL_KEY, locale: NS,
        }, Page)))
      } catch (error) {
        console.error('[dsh-sundry] github overview page registration failed:', error)
      }
      try {
        disposers.push(ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL_KEY, order: 30,
          label: () => translate('githubOverviewName'), locale: NS,
        }, SidebarIcon)))
      } catch (error) {
        console.error('[dsh-sundry] github overview left sidebar registration failed:', error)
      }
      try {
        disposers.push(ctx.slots.inject('sidebar.panellist.trailing', () => ctx.slots.register({
          name: 'sidebar.panellist.trailing', id: PANEL_KEY, locale: NS,
        }, SidebarTrailing)))
      } catch (error) {
        console.error('[dsh-sundry] github overview sidebar badge registration failed:', error)
      }
    }
    if (getShowRight()) {
      try {
        disposers.push(ctx.sidebarRightTabs.register({
          id: RIGHT_TAB_ID,
          kind: RIGHT_TAB_KIND,
          keepMounted: true,
          title: () => translate('githubOverviewTitle'),
          guide: [{
            id: 'github-overview',
            order: 45,
            title: () => translate('githubOverviewName'),
            description: () => translate('githubOverviewNote'),
            icon: GuideIcon,
          }],
        }))
      } catch (error) {
        console.error('[dsh-sundry] github overview right tab type registration failed:', error)
      }
      try {
        disposers.push(ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab', key: RIGHT_TAB_ID, locale: NS,
        }, RightTabBody)))
      } catch (error) {
        console.error('[dsh-sundry] github overview right tab body registration failed:', error)
      }
    }
    return disposers
  }

  function disposeSlots() {
    for (const dispose of slotDisposers) {
      try { if (typeof dispose === 'function') dispose() } catch (error) { /* keep disposing */ }
    }
    slotDisposers = []
  }

  function stop() {
    active = false
    if (timer !== null) { clearTimeout(timer); timer = null }
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
    disposeSlots()
    try {
      if (ctx.layout.panelInfo.getSnapshot().activePanelId === PANEL_KEY) ctx.layout.selectPanel(null)
    } catch (error) { /* layout unavailable */ }
  }

  function onVisibility() {
    if (typeof document !== 'undefined' && document.hidden === false && active) void refresh(false)
  }

  function syncSlots() {
    disposeSlots()
    slotDisposers = registerSlots()
    try {
      if (!getShowLeft() && ctx.layout.panelInfo.getSnapshot().activePanelId === PANEL_KEY) {
        ctx.layout.selectPanel(null)
      }
    } catch (error) { /* layout unavailable */ }
  }

  function apply() {
    if (!getEnabled()) {
      stop()
      return
    }
    ensureStyles()
    if (!active) {
      active = true
      if (lastSeenAt === null) {
        lastSeenAt = new Date().toISOString()
        writeStorage(LAST_SEEN_STORAGE_KEY, lastSeenAt)
        store.set({ lastSeenAt })
      }
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
      void refresh(false)
    }
    syncSlots()
  }

  function dispose() {
    disposed = true
    stop()
    if (noticeTimer !== null) { clearTimeout(noticeTimer); noticeTimer = null }
  }

  return { apply, dispose, store, refresh, markAllRead, selectItem, handoffCurrent, handoffNew, ignoreItem, unignoreItem }
}
