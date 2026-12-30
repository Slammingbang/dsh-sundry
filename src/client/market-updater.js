// Settings → 小插件合集 → 插件更新 tab: one-click updater for installed plugins.
//
// Primary source is dsh-sundry's Host route (npm/GitHub checks + DSH
// PluginManager.updateBundle). dshmarket API v1 is only a fallback when both
// npm and GitHub are unreachable. Every installed plugin is listed with its
// icon, title, description, current version and (when available) new version.
import React from 'react'
import { failureHintKey, format, invalidateMarketCheckCache, loadMarketCompat, updateTarget } from './market-logic.js'

const h = React.createElement

/**
 * Update progress lives outside the component so closing the settings panel
 * does not lose a running batch. The component unmounts; this store and the
 * async loop keep going, and the next mount reattaches to the same state.
 */
const updateStore = {
  running: false,
  total: 0,
  current: null,
  items: null,
  notice: null,
  listeners: new Set(),
  subscribe(listener) {
    updateStore.listeners.add(listener)
    return () => updateStore.listeners.delete(listener)
  },
  emit() {
    for (const listener of [...updateStore.listeners]) {
      try { listener() } catch { /* keep other listeners alive */ }
    }
  },
  patch(next) {
    Object.assign(updateStore, next)
    updateStore.emit()
  },
  setItem(name, patch) {
    if (updateStore.items === null) return
    updateStore.items = updateStore.items.map((item) => (item.name === name ? { ...item, ...patch } : item))
    updateStore.emit()
  },
}

const C = {
  root: { display: 'flex', flexDirection: 'column', gap: '10px' },
  head: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' },
  title: { fontSize: '13px', fontWeight: 600, margin: 0 },
  spacer: { flex: 1 },
  hint: { fontSize: '11.5px', color: 'var(--dsw-alias-label-secondary)', margin: 0, lineHeight: 1.45 },
  stats: { fontSize: '12.5px', margin: 0, color: 'var(--dsw-alias-label-primary)' },
  list: { display: 'flex', flexDirection: 'column', gap: '2px' },
  row: {
    display: 'flex', alignItems: 'center', gap: '10px',
    padding: '10px 12px', borderRadius: '8px',
    border: '1px solid rgba(128,128,128,0.18)',
  },
  rowMain: { flex: 1, minWidth: 0 },
  iconBox: {
    width: 34, height: 34, borderRadius: 8, flexShrink: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: 'rgba(128,128,128,0.14)', overflow: 'hidden',
  },
  iconImg: { width: 24, height: 24, objectFit: 'contain', display: 'block' },
  iconFallback: { fontSize: 13, fontWeight: 600, opacity: 0.7 },
  pkgName: { fontSize: 13, fontWeight: 600, wordBreak: 'break-word' },
  pkgDesc: { fontSize: '11.5px', opacity: 0.64, marginTop: 2, lineHeight: 1.5, wordBreak: 'break-word' },
  pkgMeta: { fontSize: 11, opacity: 0.5, marginTop: 4, lineHeight: 1.5, wordBreak: 'break-all' },
  versionArrow: { color: '#4d6bfe', fontWeight: 600, opacity: 1 },
  pkgNote: { fontSize: '11.5px', opacity: 0.64, marginTop: 3, lineHeight: 1.5, wordBreak: 'break-word' },
  pkgError: { fontSize: '11.5px', color: '#e05252', marginTop: 3, lineHeight: 1.45, wordBreak: 'break-word' },
  rowActions: { flexShrink: 0, display: 'flex', alignItems: 'center', gap: 6 },
  mini: {
    border: '1px solid rgba(77,107,254,0.6)', borderRadius: 6, padding: '4px 10px', fontSize: 12,
    background: 'rgba(77,107,254,0.12)', color: 'inherit', cursor: 'pointer',
  },
  miniDisabled: { opacity: 0.55, cursor: 'default' },
  stateUpdating: { fontSize: 11.5, color: '#4d6bfe' },
  stateDone: { fontSize: 11.5, color: '#1f9d55' },
  stateFailed: { fontSize: 11.5, color: '#e05252' },
  stateIdle: { fontSize: 11.5, color: 'var(--dsw-alias-label-secondary)' },
  buttons: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginTop: '2px' },
  primary: {
    border: 'none', borderRadius: '8px', padding: '6px 12px', fontSize: '12.5px', fontWeight: 600,
    background: '#4d6bfe', color: '#fff', cursor: 'pointer',
  },
  ghost: {
    border: '1px solid rgba(128,128,128,0.3)', borderRadius: '7px', padding: '4px 10px', fontSize: '12px',
    background: 'transparent', color: 'var(--dsw-alias-label-primary)', cursor: 'pointer',
  },
  progress: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' },
  compatBar: {
    display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap',
    padding: '8px 10px', borderRadius: '8px',
    border: '1px solid rgba(128,128,128,0.18)', background: 'rgba(128,128,128,0.06)',
  },
  compatLabel: { fontSize: '12.5px', fontWeight: 600 },
  compatSelect: {
    padding: '4px 8px', borderRadius: '7px', fontSize: '12px', maxWidth: '220px',
    border: '1px solid rgba(128,128,128,0.32)', background: 'transparent', color: 'inherit', fontFamily: 'inherit',
  },
  pickerWrap: { position: 'relative', display: 'inline-flex' },
  pickerButton: {
    display: 'inline-flex', alignItems: 'center', gap: '8px', minWidth: '150px',
    padding: '4px 8px', borderRadius: '7px', fontSize: '12px',
    border: '1px solid rgba(128,128,128,0.32)', background: 'transparent', color: 'inherit',
    fontFamily: 'inherit', cursor: 'pointer', textAlign: 'left',
  },
  pickerCaret: { marginLeft: 'auto', opacity: 0.6, fontSize: '10px' },
  pickerMenu: {
    position: 'absolute', top: 'calc(100% + 4px)', left: 0, minWidth: '180px',
    maxHeight: '260px', overflowY: 'auto', padding: '4px', zIndex: 60,
    background: 'var(--dsw-alias-bg-layer-1, #1f1f1f)',
    border: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,0.32))',
    borderRadius: '8px', boxShadow: '0 6px 20px rgba(0,0,0,0.35)',
  },
  pickerItem: {
    display: 'block', width: '100%', textAlign: 'left', padding: '5px 8px',
    border: 'none', background: 'transparent', color: 'inherit',
    fontFamily: 'inherit', fontSize: '12px', borderRadius: '5px', cursor: 'pointer', whiteSpace: 'nowrap',
  },
  pickerItemActive: { background: 'rgba(77,107,254,0.18)', color: '#4d6bfe' },
  compatSummary: { fontSize: '11.5px', color: 'var(--dsw-alias-label-secondary)' },
  compatNote: { fontSize: '11.5px', marginTop: 2 },
  notice: { display: 'flex', flexDirection: 'column', gap: '6px' },
  noticeLine: { fontSize: '12.5px', margin: 0, color: 'var(--dsw-alias-label-primary)' },
  warn: {
    display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap',
    padding: '8px 10px', borderRadius: '8px', fontSize: '12px', lineHeight: 1.45,
    background: 'rgba(232,163,61,0.14)', border: '1px solid rgba(232,163,61,0.45)',
    color: 'var(--dsw-alias-label-primary)',
  },
  error: { fontSize: '12px', color: '#e05252', margin: 0, lineHeight: 1.45, wordBreak: 'break-word' },
}

function errorText(t, error) {
  if (error === null || error === undefined) return ''
  if (error.code === 'MARKET_UNAVAILABLE') {
    return t('marketUnavailable') + (error.status ? ` (HTTP ${error.status})` : '')
  }
  if (error.code === 'MARKET_UNSUPPORTED') return t('marketUnsupported')
  return format(t('marketError'), { msg: error.message || error.code })
}

function bootVersion() {
  try {
    return globalThis.__DSH_BOOT__?.release?.version ?? ''
  } catch {
    return ''
  }
}

function failureText(t, code, message) {
  const key = failureHintKey(code)
  if (key) return t(key)
  const fallback = message ? String(message) : t('marketErrFailed')
  return code ? `${fallback} (${code})` : fallback
}

function reasonText(t, reason) {
  if (reason === 'official') return t('marketWhyOfficial')
  if (reason === 'builtin') return t('marketWhyBuiltin')
  if (reason === 'managed') return t('marketWhyManaged')
  if (reason === 'local') return t('marketWhyLocal')
  return t('marketWhyManual')
}

function renderMeta(t, item) {
  const parts = [
    h('span', { key: 'id' }, `${item.name} · v${item.installedVersion ?? '?'}`),
  ]
  if (item.updateAvailable === true && item.latestVersion && item.state !== 'done') {
    parts.push(h('span', { key: 'arrow' }, ' → '))
    parts.push(h('span', { key: 'new', style: C.versionArrow }, `v${item.latestVersion}`))
  }
  if (item.state === 'done') parts.push(h('span', { key: 'done' }, ` · ${t('marketStateDone')}`))
  if (item.status === 'up-to-date' && typeof item.prereleaseVersion !== 'string') {
    parts.push(h('span', { key: 'latest' }, ` · ${t('marketStatusLatest')}`))
  }
  if (typeof item.prereleaseVersion === 'string' && item.updateAvailable !== true && item.state !== 'done') {
    parts.push(h('span', { key: 'pre' }, ` · ${format(t('marketStatusPrerelease'), { version: item.prereleaseVersion })}`))
  }
  if (item.alignedRuntime === true && item.updateAvailable === true && item.state !== 'done') {
    parts.push(h('span', { key: 'aligned' }, ` · ${t('marketAlignedHint')}`))
  }
  if (item.status === 'check-failed') parts.push(h('span', { key: 'checkfail' }, ` · ${t('marketStatusCheckFailed')}`))
  if (item.status === 'managed') parts.push(h('span', { key: 'managed' }, ` · ${t('marketStatusManaged')}`))
  if (item.status === 'not-updatable' && item.reason) parts.push(h('span', { key: 'why' }, ` · ${reasonText(t, item.reason)}`))
  if (item.enabled === false && item.status !== 'managed') parts.push(h('span', { key: 'disabled' }, ` · ${t('marketDisabled')}`))
  return parts
}

function ItemIcon({ item }) {
  const icon = typeof item.icon === 'string' && item.icon.startsWith('data:image/') ? item.icon : null
  return h('div', { style: C.iconBox },
    icon !== null
      ? h('img', { src: icon, alt: '', style: C.iconImg })
      : h('span', { style: C.iconFallback }, String(item.title || item.name || '?').slice(0, 1).toUpperCase()))
}

function VersionPicker({ t, value, versions, onChange }) {
  const [open, setOpen] = React.useState(false)
  const wrapRef = React.useRef(null)
  React.useEffect(() => {
    if (!open) return undefined
    const close = (event) => {
      if (wrapRef.current !== null && !wrapRef.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  const label = (version) => (version === bootVersion() ? `${version} · ${t('compatCurrentTag')}` : version)
  return h('div', { ref: wrapRef, style: C.pickerWrap }, [
    h('button', {
      key: 'button', type: 'button', style: C.pickerButton,
      onClick: () => setOpen((value) => !value),
    }, [
      h('span', { key: 'text' }, label(value) || '…'),
      h('span', { key: 'caret', style: C.pickerCaret }, '▼'),
    ]),
    open ? h('div', { key: 'menu', style: C.pickerMenu }, versions.map((version) => h('button', {
      key: version, type: 'button',
      style: { ...C.pickerItem, ...(version === value ? C.pickerItemActive : {}) },
      onClick: () => { setOpen(false); onChange(version) },
    }, label(version)))) : null,
  ])
}

/**
 * @param {{ t: (key: string) => string }} props
 */
export function MarketUpdater({ t }) {
  const [data, setData] = React.useState(null)
  const [items, setItems] = React.useState([])
  const [caps, setCaps] = React.useState(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState(null)
  const [running, setRunning] = React.useState(false)
  const [current, setCurrent] = React.useState(null)
  const [notice, setNotice] = React.useState(null)
  const [compatVersions, setCompatVersions] = React.useState([])
  const [compatTarget, setCompatTarget] = React.useState(() => bootVersion())
  const [compat, setCompat] = React.useState(null)
  const [compatLoading, setCompatLoading] = React.useState(false)
  const [compatError, setCompatError] = React.useState(null)

  const aliveRef = React.useRef(true)
  const runningRef = React.useRef(false)
  const loadedRef = React.useRef(false)
  const itemsRef = React.useRef(items)
  itemsRef.current = items
  const capsRef = React.useRef(caps)
  capsRef.current = caps

  const loadCompat = React.useCallback(async (version) => {
    if (typeof version !== 'string' || version === '') return
    setCompatLoading(true)
    setCompatError(null)
    try {
      const response = await fetch(`/api/dsh-sundry/compat?dsh=${encodeURIComponent(version)}`, {
        headers: { accept: 'application/json' }, cache: 'no-store',
      })
      const body = await response.json().catch(() => null)
      if (!response.ok || body?.ok !== true) throw new Error(body?.error ?? `HTTP ${response.status}`)
      if (aliveRef.current) setCompat(body)
    } catch (err) {
      if (aliveRef.current) {
        setCompat(null)
        setCompatError(String(err?.message ?? err))
      }
    } finally {
      if (aliveRef.current) setCompatLoading(false)
    }
  }, [])

  const check = async (force = false) => {
    if (runningRef.current) return
    updateStore.patch({ items: null, notice: null })
    setLoading(true)
    setError(null)
    setNotice(null)
    try {
      const loaded = await loadMarketCompat({ force })
      if (!aliveRef.current) return
      setCaps(loaded.caps)
      setData({ total: loaded.total, source: loaded.source })
      setItems(loaded.items)
    } catch (err) {
      if (!aliveRef.current) return
      setError({ code: err?.code ?? 'MARKET_ERROR', status: err?.status, message: err?.message ?? String(err) })
      setCaps(null)
      setData(null)
      setItems([])
    } finally {
      if (aliveRef.current) setLoading(false)
    }
  }

  React.useEffect(() => {
    aliveRef.current = true
    const sync = () => {
      if (updateStore.items !== null) {
        setItems(updateStore.items)
        setData((current) => current ?? { total: updateStore.items.length, source: 'direct' })
        setLoading(false)
      }
      setRunning(updateStore.running)
      setCurrent(updateStore.current)
      setNotice(updateStore.notice)
    }
    sync()
    const unsubscribe = updateStore.subscribe(sync)
    // A batch that started before this mount keeps priority: reattach to it
    // instead of re-checking and resetting the list.
    if (!updateStore.running && updateStore.notice === null && !loadedRef.current) {
      loadedRef.current = true
      void check()
    } else {
      loadedRef.current = true
    }
    const current = bootVersion()
    if (current !== '') void loadCompat(current)
    ;(async () => {
      try {
        const response = await fetch(`/api/dsh-sundry/compat?action=versions&current=${encodeURIComponent(current)}`, {
          headers: { accept: 'application/json' }, cache: 'no-store',
        })
        const body = await response.json().catch(() => null)
        if (aliveRef.current && body?.ok === true && Array.isArray(body.versions)) {
          setCompatVersions(body.versions)
          if (body.versions.length > 0) setCompatTarget((value) => value || body.versions[0])
        }
      } catch {
        // Version list is optional; the current version still works.
      }
    })()
    return () => {
      unsubscribe()
      aliveRef.current = false
    }
  }, [])

  const runBatch = async (onlyNames) => {
    if (runningRef.current || updateStore.running) return
    if (data === null) return
    const wanted = Array.isArray(onlyNames) ? new Set(onlyNames) : null
    const queue = itemsRef.current.filter((item) => {
      if (item.gate === null || item.gate === undefined) return false
      if (wanted === null) return item.state === 'pending' || item.state === 'failed'
      return wanted.has(item.name) && (item.state === 'pending' || item.state === 'failed')
    }).map((item) => item.name)
    if (queue.length === 0 || (capsRef.current === null && itemsRef.current.find((item) => item.name === queue[0])?.gate !== 'host')) return
    runningRef.current = true
    const totalCount = queue.length
    updateStore.patch({
      running: true,
      total: totalCount,
      current: null,
      notice: null,
      items: itemsRef.current.map((item) => ({ ...item })),
    })
    let ok = 0
    let failed = 0
    let restartNeeded = false
    let refreshNeeded = false
    for (let index = 0; index < queue.length; index++) {
      const name = queue[index]
      const target = (updateStore.items ?? []).find((item) => item.name === name)
      if (target === undefined) continue
      updateStore.setItem(name, { state: 'updating', errorCode: null, errorMessage: null })
      updateStore.patch({ current: { index: index + 1, total: totalCount, name, percent: null } })
      const onProgress = (percent) => {
        updateStore.patch({ current: { index: index + 1, total: totalCount, name, percent } })
      }
      let result
      try {
        result = await updateTarget(capsRef.current, target, onProgress)
      } catch (err) {
        result = { state: 'failed', code: 'UPDATE_FAILED', message: String(err?.message ?? err) }
      }
      if (result.state === 'succeeded') {
        ok += 1
        if (result.restartRequired) restartNeeded = true
        if (result.refreshRequired) refreshNeeded = true
        updateStore.setItem(name, { state: 'done', installedVersion: result.installedVersion || target.latestVersion })
      } else {
        failed += 1
        updateStore.setItem(name, { state: 'failed', errorCode: result.code ?? 'UPDATE_FAILED', errorMessage: result.message ?? '' })
      }
    }
    if (ok > 0) {
      invalidateMarketCheckCache()
      void loadCompat(compatTarget)
    }
    if (ok > 0 && !restartNeeded && !refreshNeeded) refreshNeeded = true
    runningRef.current = false
    updateStore.patch({ running: false, current: null, notice: { ok, failed, restartNeeded, refreshNeeded } })
  }

  const total = data?.total ?? 0
  const remaining = items.filter((item) => item.gate !== null && item.gate !== undefined && item.state !== 'done').length
  const managedCount = items.filter((item) => item.managedKind !== undefined && item.managedKind !== null).length
  const updatable = remaining + managedCount
  const pendingCount = items.filter((item) => item.gate !== null && item.gate !== undefined && item.state === 'pending').length
  const failedCount = items.filter((item) => item.gate !== null && item.gate !== undefined && item.state === 'failed').length
  const checkFailedCount = items.filter((item) => item.status === 'check-failed').length
  const checked = data !== null
  const hasTargets = pendingCount > 0 || failedCount > 0
  const canUpdateAll = checked && !running && !loading && hasTargets
  const updateAllLabel = !checked || remaining === 0
    ? t('marketUpdateAllPlain')
    : pendingCount > 0
      ? format(t('marketUpdateAll'), { n: remaining })
      : format(t('marketRetryFailed'), { n: remaining })

  const children = []
  children.push(h('div', { key: 'head', style: C.head }, [
    h('h3', { key: 'title', style: C.title }, t('marketTitle')),
    h('span', { key: 'spacer', style: C.spacer }),
    h('button', {
      key: 'update-all', type: 'button',
      style: { ...C.primary, opacity: canUpdateAll ? 1 : 0.45, cursor: canUpdateAll ? 'pointer' : 'not-allowed' },
      disabled: !canUpdateAll,
      title: checked ? undefined : t('marketNotCheckedHint'),
      onClick: () => { if (canUpdateAll) void runBatch() },
    }, updateAllLabel),
    h('button', {
      key: 'check', type: 'button', style: C.ghost,
      disabled: loading || running,
      onClick: () => { void check(true) },
    }, loading ? t('marketChecking') : t('marketCheck')),
  ]))
  children.push(h('p', { key: 'hint', style: C.hint }, t('marketHint')))
  const compatText = (status) => t(`compatStatus${status[0].toUpperCase()}${status.slice(1)}`)
  const compatNames = new Map((compat?.plugins ?? []).map((plugin) => [plugin.name, plugin]))
  const compatChoices = compatVersions.length > 0 ? compatVersions : [compatTarget].filter((value) => value !== '')
  children.push(h('div', { key: 'compat', style: C.compatBar }, [
    h('span', { key: 'label', style: C.compatLabel }, t('compatTitle')),
    h(VersionPicker, {
      key: 'select', t, value: compatTarget, versions: compatChoices,
      onChange: (next) => { setCompatTarget(next); void loadCompat(next) },
    }),
    h('button', {
      key: 'run', type: 'button', style: C.ghost, disabled: compatLoading,
      onClick: () => { void loadCompat(compatTarget) },
    }, compatLoading ? t('compatChecking') : t('compatCheck')),
    compat === null ? null : h('span', { key: 'sum', style: C.compatSummary },
      `${t('compatSummary')} ${compat.total} · ${t('compatStatusOk')} ${compat.counts.ok} · ${t('compatStatusBad')} ${compat.counts.bad} · ${t('compatStatusUndeclared')} ${compat.counts.undeclared}`),
    compatError === null ? null : h('span', { key: 'err', style: C.error }, compatError),
  ]))

  if (error !== null) children.push(h('p', { key: 'error', style: C.error }, errorText(t, error)))

  if (!checked && !loading && error === null) {
    children.push(h('p', { key: 'not-checked', style: C.hint }, t('marketNotCheckedHint')))
  }

  if (data !== null) {
    children.push(h('p', { key: 'stats', style: C.stats }, (updatable > 0 || checkFailedCount > 0)
      ? format(t('marketSummary'), { total, updatable })
      : format(t('marketAllLatest'), { total })))
    children.push(h('p', { key: 'source', style: C.hint }, t(data.source === 'market' ? 'marketSourceMarket' : 'marketSourceDirect')))

    if (running && current !== null) {
      children.push(h('div', { key: 'progress', style: C.progress }, typeof current.percent === 'number'
        ? format(t('marketUpdatingPercent'), { i: current.index, total: current.total, name: current.name, percent: current.percent })
        : format(t('marketUpdating'), { i: current.index, total: current.total, name: current.name })))
    }

    if (notice !== null) {
      const lines = [h('p', { key: 'done', style: C.noticeLine }, format(t('marketDone'), { ok: notice.ok, failed: notice.failed }))]
      if (notice.restartNeeded) {
        lines.push(h('div', { key: 'restart', style: C.warn }, [
          h('span', { key: 'text' }, t('marketRestartNeeded')),
        ]))
      } else if (notice.refreshNeeded) {
        lines.push(h('div', { key: 'refresh', style: C.warn }, [
          h('span', { key: 'text', style: { flex: 1 } }, t('marketRefreshNeeded')),
          h('button', {
            key: 'refresh-btn', type: 'button', style: C.primary,
            onClick: () => { try { location.reload() } catch (error) { /* ignore */ } },
          }, t('marketRefresh')),
        ]))
      }
      children.push(h('div', { key: 'notice', style: C.notice }, lines))
    }

    if (items.length > 0) {
      children.push(h('div', { key: 'list', style: C.list }, items.map((item) => {
        const actionable = item.gate !== null && item.gate !== undefined
          && (item.state === 'pending' || item.state === 'failed')
        const canUpdateOne = actionable && !running && !loading
        const stateLabel = item.state === 'updating' ? t('marketStateUpdating')
          : item.state === 'done' ? t('marketStateDone')
            : item.state === 'failed' ? t('marketStateFailed')
              : null
        const actionStyle = item.state === 'updating' ? C.stateUpdating : item.state === 'done' ? C.stateDone : C.stateFailed
        return h('div', { key: item.name, style: C.row }, [
          h(ItemIcon, { key: 'icon', item }),
          h('div', { key: 'main', style: C.rowMain }, [
            h('div', { key: 'name', style: C.pkgName }, item.title || item.name),
            item.description ? h('div', { key: 'desc', style: C.pkgDesc }, item.description) : null,
            h('div', { key: 'meta', style: C.pkgMeta }, renderMeta(t, item)),
            compatNames.has(item.name)
              ? h('div', {
                  key: 'compat',
                  style: {
                    ...C.compatNote,
                    color: compatNames.get(item.name).status === 'bad' ? '#e05252'
                      : compatNames.get(item.name).status === 'undeclared' ? '#c98a1b' : undefined,
                  },
                }, `${t('compatTitle')}：${compatText(compatNames.get(item.name).status)}${compatNames.get(item.name).note ? `（${compatNames.get(item.name).note}）` : ''}`)
              : null,
            item.status === 'managed'
              ? h('div', { key: 'note', style: C.pkgNote }, t(item.managedKind === 'self' ? 'marketManagedSelf' : 'marketManagedOfficial'))
              : null,
            item.status === 'check-failed'
              ? h('div', { key: 'checkerr', style: C.pkgError }, `${item.error ?? 'check failed'}`)
              : null,
            item.state === 'failed'
              ? h('div', { key: 'err', style: C.pkgError }, failureText(t, item.errorCode, item.errorMessage))
              : null,
          ].filter(Boolean)),
          h('div', { key: 'actions', style: C.rowActions }, [
            ...(stateLabel !== null ? [h('span', { key: 'state', style: actionStyle }, stateLabel)] : []),
            ...(item.status === 'managed' ? [h('span', { key: 'state', style: C.stateIdle }, t('marketStatusManaged'))] : []),
            ...(item.status === 'not-updatable' ? [h('span', { key: 'state', style: C.stateIdle }, '')] : []),
            ...(canUpdateOne ? [h('button', {
              key: 'one', type: 'button', style: C.mini,
              onClick: () => { void runBatch([item.name]) },
            }, item.state === 'failed' ? t('marketRetryOne') : t('marketUpdateOne'))] : []),
          ]),
        ])
      })))
    }

  } else if (loading) {
    children.push(h('p', { key: 'checking', style: C.hint }, t('marketChecking')))
  }

  return h('div', { style: C.root }, children)
}
