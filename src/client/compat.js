// Settings → 小插件合集 → 兼容性 tab: declared DSH ranges of installed plugins.
import React from 'react'

const h = React.createElement
const ROUTE = '/api/dsh-sundry/compat'

const C = {
  root: { display: 'flex', flexDirection: 'column', gap: '12px' },
  head: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' },
  title: { fontSize: '13px', fontWeight: 600, margin: 0 },
  badge: {
    fontSize: '11px', color: 'var(--dsw-alias-label-secondary)',
    background: 'var(--dsw-alias-bg-layer-2)', border: '1px solid var(--dsw-alias-border-l1)',
    borderRadius: '999px', padding: '1px 8px', whiteSpace: 'nowrap',
  },
  controls: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' },
  input: {
    width: '140px', padding: '5px 8px', borderRadius: '7px', fontSize: '12px',
    border: '1px solid rgba(128,128,128,0.32)', background: 'transparent', color: 'inherit',
    fontFamily: 'inherit', outline: 'none',
  },
  button: {
    padding: '5px 12px', borderRadius: '7px', fontSize: '12px', cursor: 'pointer',
    border: '1px solid rgba(128,128,128,0.32)', background: 'rgba(128,128,128,0.12)', color: 'inherit',
    fontFamily: 'inherit',
  },
  hint: { fontSize: '11.5px', color: 'var(--dsw-alias-label-secondary)', margin: 0, lineHeight: 1.45 },
  stats: { fontSize: '12.5px', margin: 0 },
  list: { display: 'flex', flexDirection: 'column', gap: '2px' },
  row: {
    display: 'flex', alignItems: 'center', gap: '10px',
    padding: '9px 12px', borderRadius: '8px',
    border: '1px solid rgba(128,128,128,0.18)',
  },
  rowMain: { flex: 1, minWidth: 0 },
  name: { fontSize: '13px', fontWeight: 600, wordBreak: 'break-word' },
  meta: { fontSize: '11px', opacity: 0.62, marginTop: 3, lineHeight: 1.5, wordBreak: 'break-word' },
  status: { fontSize: '11.5px', flexShrink: 0, whiteSpace: 'nowrap' },
  error: { fontSize: '12px', color: '#e05252', margin: 0, lineHeight: 1.45 },
}

function bootVersion() {
  try {
    return globalThis.__DSH_BOOT__?.release?.version ?? ''
  } catch {
    return ''
  }
}

const STATUS_STYLE = {
  ok: { color: '#2f9e62' },
  bad: { color: '#e05252' },
  undeclared: { color: '#c98a1b' },
  missing: { color: '#e05252' },
}

export function CompatPanel({ t }) {
  const [target, setTarget] = React.useState(() => bootVersion())
  const [data, setData] = React.useState(null)
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState(null)

  const load = React.useCallback(async (version) => {
    if (version === '') return
    setLoading(true)
    setError(null)
    try {
      const response = await fetch(`${ROUTE}?dsh=${encodeURIComponent(version)}`, {
        headers: { accept: 'application/json' }, cache: 'no-store',
      })
      const body = await response.json().catch(() => null)
      if (!response.ok || body?.ok !== true) throw new Error(body?.error ?? `HTTP ${response.status}`)
      setData(body)
    } catch (err) {
      setError(String(err?.message ?? err))
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => { load(target) }, [])

  const statusText = (status) => t(`compatStatus${status[0].toUpperCase()}${status.slice(1)}`)

  return h('div', { style: C.root }, [
    h('div', { key: 'head', style: C.head }, [
      h('h3', { key: 'title', style: C.title }, t('compatTitle')),
      bootVersion() === '' ? null : h('span', { key: 'now', style: C.badge }, `${t('compatCurrent')} ${bootVersion()}`),
    ]),
    h('div', { key: 'controls', style: C.controls }, [
      h('span', { key: 'label', style: C.hint }, t('compatTarget')),
      h('input', {
        key: 'input', style: C.input, value: target, spellCheck: false,
        placeholder: '0.3.0-rc.5',
        onChange: (event) => setTarget(event.target.value.trim()),
        onKeyDown: (event) => { if (event.key === 'Enter') load(target) },
      }),
      h('button', { key: 'run', type: 'button', style: C.button, disabled: loading || target === '', onClick: () => load(target) },
        loading ? t('compatChecking') : t('compatCheck')),
      h('button', { key: 'now', type: 'button', style: C.button, onClick: () => { const v = bootVersion(); setTarget(v); load(v) } },
        t('compatUseCurrent')),
    ]),
    h('p', { key: 'hint', style: C.hint }, t('compatHint')),
    error === null ? null : h('p', { key: 'error', style: C.error }, error),
    data === null ? null : [
      h('p', { key: 'stats', style: C.stats },
        `${t('compatSummary')} ${data.total} · ${t('compatStatusOk')} ${data.counts.ok} · ${t('compatStatusBad')} ${data.counts.bad} · ${t('compatStatusUndeclared')} ${data.counts.undeclared}`),
      h('div', { key: 'list', style: C.list }, data.plugins.map((plugin) => h('div', { key: plugin.name, style: C.row }, [
        h('div', { key: 'main', style: C.rowMain }, [
          h('div', { key: 'name', style: C.name }, plugin.name),
          h('div', { key: 'meta', style: C.meta },
            `v${plugin.version || '?'} · ${plugin.ranges.length === 0 ? t('compatNoRange') : plugin.ranges.map((r) => r.range).join(' | ')}${plugin.note ? ` · ${plugin.note}` : ''}`),
        ]),
        h('span', { key: 'status', style: { ...C.status, ...(STATUS_STYLE[plugin.status] ?? {}) } }, statusText(plugin.status)),
      ]))),
    ],
  ])
}
