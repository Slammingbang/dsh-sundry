// Long-paste folding for the composer: a huge paste becomes one native reference
// capsule; clicking opens a viewer/editor, sending expands the (edited) text back.
// Reference: dsh-paste-spill (MIT) — simplified and re-implemented for dsh-sundry.
import React from 'react'

const h = React.createElement
export const SOURCE = 'dsh-sundry-paste'
export const FOLD_BYTES = 3000
export const FOLD_MIN_BYTES = 100
export const FOLD_MAX_BYTES = 1000000

/** Clamp a configured fold threshold to the supported range; invalid input falls back to 3000. */
export function normalizeFoldBytes(value) {
  if (value === undefined || value === null) return FOLD_BYTES
  const raw = typeof value === 'number' ? value : String(value).trim()
  if (raw === '') return FOLD_BYTES
  const number = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(number)) return FOLD_BYTES
  return Math.min(FOLD_MAX_BYTES, Math.max(FOLD_MIN_BYTES, Math.round(number)))
}
const STYLE_ID = 'dsh-sundry-paste-fold-style'
const STORE_KEY = 'dsh-sundry:paste-fold-store'
const STORE_MAX_ENTRIES = 20
const STORE_MAX_CHARS = 2000000
/** How long the text of an expanded/deleted capsule stays available for undo (Alt+Z). */
const RETIRED_TTL_MS = 15 * 60 * 1000
const RETIRED_MAX = 10
const PASTE_INPUT_TYPES = { insertFromPaste: true, insertFromPasteAsQuotation: true }
const ARMED_POLL_MS = 200
const ARMED_MAX_TRIES = 150
const CHIP_PLACEHOLDER = '\uFFFC'
const encoder = typeof TextEncoder === 'function' ? new TextEncoder() : null

const CSS = `
.dsu-pf-backdrop{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box}
.dsu-pf-panel{width:min(760px,100%);max-height:min(82vh,660px);display:flex;flex-direction:column;gap:10px;padding:16px 18px;border-radius:14px;background:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base,#1e1e1e));color:var(--dsw-alias-label-primary,#e6e6e6);border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.35));box-shadow:0 18px 50px rgba(0,0,0,.45);box-sizing:border-box;font-size:13px;line-height:1.5}
.dsu-pf-head{display:flex;align-items:baseline;gap:10px;min-width:0}
.dsu-pf-title{font-weight:600;font-size:14px;white-space:nowrap}
.dsu-pf-meta{color:var(--dsw-alias-label-secondary,#9a9a9a);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsu-pf-text{flex:1 1 auto;min-height:220px;width:100%;box-sizing:border-box;resize:vertical;padding:10px 12px;border-radius:10px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.35));background:var(--dsw-specific-input-major,var(--dsw-alias-bg-layer-2,rgba(128,128,128,.08)));color:inherit;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;line-height:1.6;outline:none}
.dsu-pf-text:focus{border-color:var(--dsw-alias-state-business-primary,#4d6bfe)}
.dsu-pf-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dsu-pf-btn{appearance:none;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.35));background:rgba(128,128,128,.10);color:inherit;border-radius:8px;padding:6px 12px;font:inherit;font-size:12px;font-weight:500;line-height:1.2;cursor:pointer;white-space:nowrap}
.dsu-pf-btn:hover{background:rgba(128,128,128,.22)}
.dsu-pf-btn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:1px}
.dsu-pf-btn-primary{background:var(--dsw-alias-state-business-primary,#4d6bfe);border-color:transparent;color:#fff}
.dsu-pf-btn-primary:hover{background:var(--dsw-alias-state-business-primary,#4d6bfe);filter:brightness(1.08)}
.dsu-pf-btn-danger{color:var(--dsw-alias-state-error-primary,#e5534b)}
.dsu-pf-spacer{flex:1 1 auto}
.dsu-pf-status{font-size:12px;color:var(--dsw-alias-state-error-primary,#e5534b);min-height:0}
.dsu-pf-status:empty{display:none}
`

export function utf8Bytes(text) {
  if (encoder !== null) return encoder.encode(text).length
  let bytes = 0
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i)
    if (code < 0x80) bytes += 1
    else if (code < 0x800) bytes += 2
    else if (code >= 0xd800 && code <= 0xdbff) { bytes += 4; i += 1 }
    else bytes += 3
  }
  return bytes
}

export function countLines(text) {
  if (typeof text !== 'string' || text === '') return 0
  return text.split(/\r\n|\r|\n/u).length
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B'
  const kb = bytes / 1024
  if (kb < 1000) return kb.toFixed(kb < 10 ? 1 : 0) + ' KB'
  return (kb / 1024).toFixed(1) + ' MB'
}

function formatCount(chars) {
  if (chars < 1000) return String(chars)
  return (chars / 1000).toFixed(chars < 10000 ? 1 : 0) + 'k'
}

function fillTemplate(template, vars) {
  return String(template).replace(/\{(\w+)\}/gu, (whole, key) => (
    vars && Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : whole
  ))
}

export function foldPreview(text) {
  const flat = String(text).replace(/\s+/gu, ' ').trim()
  const chars = [...flat]
  return chars.length > 12 ? chars.slice(0, 12).join('') + '…' : flat
}

export function foldLabel(text, translate) {
  return fillTemplate(translate('pasteFoldChipLabel'), {
    preview: foldPreview(text),
    size: formatCount(String(text).length),
  })
}

/** The renderings a pasted payload may have in the editor, best guess first. */
export function normalizations(text) {
  const variants = [text]
  const lf = text.replace(/\r\n?/gu, '\n')
  if (lf !== text) variants.push(lf)
  const stripped = text.replace(/[\u200B-\u200D\uFEFF]/gu, '')
  if (stripped !== text) variants.push(stripped)
  const both = lf.replace(/[\u200B-\u200D\uFEFF]/gu, '')
  if (both !== text && !variants.includes(both)) variants.push(both)
  const noPlaceholders = lf.replace(/[\uE100-\uE11D\uFFFC]/gu, '')
  if (noPlaceholders !== text && !variants.includes(noPlaceholders)) variants.push(noPlaceholders)
  return variants
}

export function insertedRun(previous, current) {
  if (typeof current !== 'string' || current === '') return null
  const before = typeof previous === 'string' ? previous : ''
  if (before === current) return null
  let head = 0
  const maxHead = Math.min(before.length, current.length)
  while (head < maxHead && before[head] === current[head]) head += 1
  let tail = 0
  const maxTail = Math.min(before.length - head, current.length - head)
  while (tail < maxTail && before[before.length - 1 - tail] === current[current.length - 1 - tail]) tail += 1
  const run = current.slice(head, current.length - tail)
  return run === '' ? null : run
}

function settleTurn() {
  if (typeof setTimeout !== 'function') return Promise.resolve(false)
  return new Promise((resolve) => { setTimeout(() => resolve(true), 0) })
}

/** Detect-coordinate span of one chip, read from stock's projection. */
export function detectSpanOfRef(projection, ref, draftRev) {
  const occurrences = projection === null || projection === undefined ? undefined : projection.occurrences
  if (!Array.isArray(occurrences)) return null
  let delta = 0
  for (const occurrence of occurrences) {
    if (occurrence === null || occurrence === undefined) continue
    const length = typeof occurrence.length === 'number' ? occurrence.length : 0
    const offset = typeof occurrence.offset === 'number' ? occurrence.offset : 0
    const start = offset - delta
    if (occurrence.source === SOURCE && occurrence.ref === ref) {
      return { start, end: start + 1, draftRev }
    }
    delta += Math.max(0, length - 1)
  }
  return null
}

export function liveFoldRefs(shell) {
  if (shell === null || shell === undefined) return null
  const projection = shell.projection
  if (projection === null || projection === undefined) return null
  const occurrences = projection.occurrences
  if (!Array.isArray(occurrences)) return null
  const refs = new Set()
  for (const occurrence of occurrences) {
    if (occurrence === null || occurrence === undefined) continue
    if (occurrence.source === SOURCE && typeof occurrence.ref === 'string') refs.add(occurrence.ref)
  }
  return refs
}

export function pastedRunSpan(shell, text, draftRev) {
  if (typeof text !== 'string' || text === '') return null
  if (shell === null || shell === undefined || typeof shell.caretSpan !== 'function') return null
  let caret = null
  try { caret = shell.caretSpan() } catch (error) { return null }
  if (caret === null || caret === undefined) return null
  const end = typeof caret.end === 'number' ? caret.end : null
  if (end === null || caret.start !== end) return null
  const projection = shell.projection
  const detect = projection === null || projection === undefined ? undefined : projection.detectText
  if (typeof detect !== 'string') {
    const plain = normalizations(text).find((variant) => variant.length <= end)
    if (plain === undefined) return null
    return { start: end - plain.length, end, draftRev, text: plain }
  }
  for (const variant of normalizations(text)) {
    const start = end - variant.length
    if (start >= 0 && detect.slice(start, end) === variant) return { start, end, draftRev, text: variant }
  }
  for (const variant of normalizations(text)) {
    const first = detect.indexOf(variant)
    if (first < 0) continue
    if (detect.indexOf(variant, first + 1) >= 0) continue
    return { start: first, end: first + variant.length, draftRev, text: variant }
  }
  return null
}

function writeSpan(shell, span, text) {
  if (shell === null || shell === undefined) return false
  const actions = shell.actions
  const write = actions !== undefined && typeof actions.insertText === 'function'
    ? (value) => actions.insertText(value, span)
    : typeof shell.insertText === 'function'
      ? (value) => shell.insertText(value, span)
      : null
  if (write === null) return false
  try { return write(text) === true } catch (error) { return false }
}

/** Write over one chip's detect span: text to expand, '' to delete. */
export function writeOverChip(shell, ref, text, consumeSeparator = false) {
  if (shell === null || shell === undefined) return false
  const snapshot = shell.state === undefined ? undefined : shell.state.getSnapshot()
  const rev = snapshot === undefined ? undefined : snapshot.draftRev
  const projection = shell.projection
  const span = detectSpanOfRef(projection, ref, rev)
  if (span === null || typeof rev !== 'number') return false
  const detect = projection === null || projection === undefined ? undefined : projection.detectText
  let end = span.end
  if (
    consumeSeparator &&
    typeof detect === 'string' &&
    detect.slice(end, end + 1) === ' ' &&
    (consumeSeparator === 'always' || detect.slice(end + 1).trim() === '')
  ) end += 1
  const target = end === span.end ? span : { start: span.start, end, draftRev: rev }
  return writeSpan(shell, target, text)
}

export function createPasteInbox() {
  let pending = null
  const bySession = new Map()
  let seq = 0
  const isFresh = (entry, maxAgeMs) => entry !== null && Date.now() - entry.at <= maxAgeMs
  const drop = (entry) => {
    if (pending === entry) pending = null
    if (entry.sessionId !== null && bySession.get(entry.sessionId) === entry) bySession.delete(entry.sessionId)
  }
  return {
    record(text, source, sessionId) {
      if (typeof text !== 'string' || text === '') return null
      seq += 1
      const entry = {
        pasteId: seq,
        text,
        bytes: utf8Bytes(text),
        at: Date.now(),
        source,
        sessionId: sessionId === undefined || sessionId === null ? null : String(sessionId),
      }
      pending = entry
      if (entry.sessionId !== null) {
        bySession.set(entry.sessionId, entry)
        if (bySession.size > 12) {
          const oldest = bySession.keys().next()
          if (oldest.done !== true) bySession.delete(oldest.value)
        }
      }
      return entry
    },
    take(sessionId, maxAgeMs = 4000) {
      const key = sessionId === undefined || sessionId === null ? null : String(sessionId)
      if (key !== null) {
        const own = bySession.get(key)
        if (own === undefined) return null
        drop(own)
        return isFresh(own, maxAgeMs) ? own : null
      }
      const entry = pending
      if (entry !== null) drop(entry)
      return entry !== null && isFresh(entry, maxAgeMs) ? entry : null
    },
    reset() {
      pending = null
      bySession.clear()
    },
  }
}

function el(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function ensureStyles() {
  if (typeof document === 'undefined' || document.head == null) return null
  if (document.getElementById(STYLE_ID) !== null) return null
  const node = document.createElement('style')
  node.id = STYLE_ID
  node.dataset.plugin = 'dsh-sundry'
  node.textContent = CSS
  document.head.appendChild(node)
  return node
}

function PasteFoldIcon(props) {
  const size = props !== undefined && props !== null && typeof props.size === 'number' && props.size > 0 ? props.size : 14
  const className = props !== undefined && props !== null && typeof props.className === 'string' ? props.className : undefined
  return h('svg', {
    width: size, height: size, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor',
    strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
    className,
    style: { display: 'block' },
  }, [
    h('path', { key: 'doc', d: 'M4 1.8h5l3.2 3.2v9.2H4z' }),
    h('path', { key: 'fold', d: 'M9 1.8v3.2h3.2' }),
    h('path', { key: 'line', d: 'M6 8h4M6 10.6h3' }),
  ])
}

function PasteFoldMount(props) {
  const sessionId = props === undefined ? undefined : props.sessionId
  const onMount = props === undefined ? undefined : props.onMount
  const ref = React.useRef(null)
  React.useLayoutEffect(() => {
    const node = ref.current
    let card = null
    if (node !== null && typeof node.closest === 'function') {
      card = node.closest('[data-composer-card]')
      if (card !== null && sessionId !== undefined && sessionId !== null) {
        card.setAttribute('data-dsu-session', String(sessionId))
      }
    }
    if (typeof onMount === 'function') onMount(sessionId)
    return () => {
      if (card !== null) card.removeAttribute('data-dsu-session')
    }
  }, [sessionId, onMount])
  return h('span', { ref, style: { display: 'none' }, 'aria-hidden': true })
}

export function createPasteFoldRuntime(ctx, translate, getEnabled, getThreshold) {
  const foldTextByRef = new Map()
  const foldsBySession = new Map()
  const storedRecords = new Map()
  const watchers = new Map()
  const pendingSessions = new Set()
  const armed = new Map()
  const inbox = createPasteInbox()
  let disposers = []
  let active = false
  let retryFrame = null
  let foldSeq = 0
  let retrySeq = 0
  let modal = null
  let styleNode = null
  /** Per-composer guard tokens: our own in-place writes must not be re-read as user edits. */
  const writeGuards = new WeakMap()

  const beginWriteGuard = (shell) => {
    const store = shell === null || shell === undefined ? undefined : shell.state
    if (store === undefined || store === null) return { release() {} }
    const list = writeGuards.get(store) ?? []
    const token = { active: true }
    list.push(token)
    writeGuards.set(store, list)
    return {
      release() {
        if (!token.active) return
        token.active = false
        const current = writeGuards.get(store)
        if (current === undefined) return
        const next = current.filter((item) => item !== token)
        if (next.length === 0) writeGuards.delete(store)
        else writeGuards.set(store, next)
      },
    }
  }

  const consumeWriteGuard = (store) => {
    const list = writeGuards.get(store)
    if (list === undefined || list.length === 0) return false
    const token = list.pop()
    if (token !== undefined) token.active = false
    if (list.length === 0) writeGuards.delete(store)
    return true
  }

  const say = (key) => {
    try {
      const value = translate(key)
      if (typeof value === 'string' && value !== '') return value
    } catch (error) { /* fall through */ }
    return key
  }

  /** Live fold threshold in UTF-8 bytes; read on every paste so changes apply immediately. */
  const foldThreshold = () => {
    if (typeof getThreshold !== 'function') return FOLD_BYTES
    try { return normalizeFoldBytes(getThreshold()) } catch (error) { return FOLD_BYTES }
  }

  const keyOf = (sessionId) => (sessionId === undefined || sessionId === null ? null : String(sessionId))

  const entriesOf = (sessionId) => {
    const key = keyOf(sessionId)
    if (key === null) return []
    const list = foldsBySession.get(key)
    return list === undefined ? [] : list
  }

  const setEntries = (sessionId, list) => {
    const key = keyOf(sessionId)
    if (key === null) return
    if (list.length === 0) foldsBySession.delete(key)
    else foldsBySession.set(key, list)
  }

  const removeEntry = (sessionId, ref) => {
    const kept = entriesOf(sessionId).filter((entry) => entry.ref !== ref)
    setEntries(sessionId, kept)
  }

  const shellOf = (sessionId) => {
    if (sessionId === undefined || sessionId === null) return null
    try {
      return ctx.conversation.input.shell(sessionId) ?? null
    } catch (error) {
      return null
    }
  }

  // ---- persistence: keep held texts across page reloads so a mirrored draft
  // (where a chip becomes plain label text) can be restored instead of sending the label.
  const persistStore = () => {
    if (typeof globalThis.localStorage === 'undefined') return
    try {
      const records = []
      for (const [ref, record] of storedRecords) records.push({ ref, ...record })
      if (records.length === 0) globalThis.localStorage.removeItem(STORE_KEY)
      else globalThis.localStorage.setItem(STORE_KEY, JSON.stringify(records))
    } catch (error) { /* storage may be full or unavailable */ }
  }

  /** Drop retired records past their retention window or over the retired cap. */
  const pruneRetired = () => {
    let changed = false
    const now = Date.now()
    for (const [ref, record] of [...storedRecords]) {
      if (record.retiredAt === undefined) continue
      if (now - record.retiredAt > RETIRED_TTL_MS) {
        storedRecords.delete(ref)
        foldTextByRef.delete(ref)
        changed = true
      }
    }
    const retired = [...storedRecords.entries()].filter(([, record]) => record.retiredAt !== undefined)
    if (retired.length > RETIRED_MAX) {
      retired.sort((a, b) => a[1].retiredAt - b[1].retiredAt)
      for (const [ref] of retired.slice(0, retired.length - RETIRED_MAX)) {
        storedRecords.delete(ref)
        foldTextByRef.delete(ref)
        changed = true
      }
    }
    return changed
  }

  /**
   * Keep an expanded/deleted capsule's text for a while. Alt+Z in the composer can
   * restore the chip node, and it must still be openable and serializable.
   */
  const retireRecord = (ref) => {
    const record = storedRecords.get(ref)
    const held = foldTextByRef.get(ref)
    if (record !== undefined) {
      storedRecords.set(ref, { ...record, retiredAt: Date.now() })
    } else if (typeof held === 'string') {
      storedRecords.set(ref, { label: '', text: held, bytes: utf8Bytes(held), retiredAt: Date.now() })
    }
    pruneRetired()
    persistStore()
  }

  /** A retired ref that is back in the editor (undo) becomes active again. */
  const reactivateLive = (shell) => {
    if (storedRecords.size === 0) return false
    const refs = liveFoldRefs(shell)
    if (refs === null) return false
    let changed = false
    for (const [ref, record] of [...storedRecords]) {
      if (record.retiredAt === undefined || !refs.has(ref)) continue
      const { retiredAt, ...active } = record
      storedRecords.set(ref, active)
      changed = true
    }
    if (changed) persistStore()
    return changed
  }

  const rememberRecord = (ref, label, text) => {
    pruneRetired()
    storedRecords.set(ref, { label, text, bytes: utf8Bytes(text) })
    if (storedRecords.size > STORE_MAX_ENTRIES) {
      const oldest = storedRecords.keys().next()
      if (oldest.done !== true) storedRecords.delete(oldest.value)
    }
    let total = 0
    for (const record of storedRecords.values()) total += record.text.length
    while (total > STORE_MAX_CHARS && storedRecords.size > 1) {
      const oldest = storedRecords.keys().next()
      if (oldest.done === true) break
      const victim = storedRecords.get(oldest.value)
      total -= victim.text.length
      storedRecords.delete(oldest.value)
    }
    persistStore()
  }

  const loadStore = () => {
    if (typeof globalThis.localStorage === 'undefined') return
    try {
      const raw = globalThis.localStorage.getItem(STORE_KEY)
      if (typeof raw !== 'string' || raw === '') return
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed)) return
      for (const record of parsed) {
        if (record === null || typeof record !== 'object') continue
        if (typeof record.ref !== 'string' || typeof record.label !== 'string' || typeof record.text !== 'string') continue
        storedRecords.set(record.ref, { label: record.label, text: record.text, bytes: utf8Bytes(record.text), ...(typeof record.retiredAt === 'number' ? { retiredAt: record.retiredAt } : {}) })
        foldTextByRef.set(record.ref, record.text)
      }
    } catch (error) { /* ignore corrupt store */ }
  }

  const writeInternal = (shell, ref, text, consume) => {
    const guard = beginWriteGuard(shell)
    let ok = false
    try {
      ok = writeOverChip(shell, ref, text, consume)
    } catch (error) {
      ok = false
    }
    if (!ok) guard.release()
    else if (typeof setTimeout === 'function') setTimeout(() => guard.release(), 0)
    return ok
  }

  const restoreStoredLabels = (shell) => {
    if (storedRecords.size === 0) return
    let changed = false
    for (let guard = 0; guard < 20 && storedRecords.size > 0; guard += 1) {
      const snapshot = shell === null || shell === undefined || shell.state === undefined ? undefined : shell.state.getSnapshot()
      const detect = shell === null || shell === undefined || shell.projection === null || shell.projection === undefined ? undefined : shell.projection.detectText
      const rev = snapshot === undefined ? undefined : snapshot.draftRev
      if (typeof detect !== 'string' || typeof rev !== 'number') break
      let did = false
      for (const [ref, record] of [...storedRecords]) {
        // Expanded or deleted capsules keep their text only for undo; never write them back.
        if (record.retiredAt !== undefined) continue
        const at = detect.indexOf(record.label)
        if (at < 0) continue
        const guard = beginWriteGuard(shell)
        const ok = writeSpan(shell, { start: at, end: at + record.label.length, draftRev: rev }, record.text)
        if (!ok) { guard.release(); continue }
        if (typeof setTimeout === 'function') setTimeout(() => guard.release(), 0)
        storedRecords.delete(ref)
        foldTextByRef.delete(ref)
        for (const sessionKey of [...foldsBySession.keys()]) {
          const kept = entriesOf(sessionKey).filter((item) => item.ref !== ref)
          if (kept.length !== entriesOf(sessionKey).length) setEntries(sessionKey, kept)
        }
        changed = true
        did = true
        break
      }
      if (!did) break
    }
    if (changed) persistStore()
  }

  const restoreHeldTextOverLabel = (shell, entry, from) => {
    const held = foldTextByRef.get(entry.ref)
    if (typeof held !== 'string' || held === '') return false
    if (typeof entry.label !== 'string' || entry.label === '') return false
    const projection = shell === null || shell === undefined ? undefined : shell.projection
    const detect = projection === null || projection === undefined ? undefined : projection.detectText
    const rev = shell === null || shell === undefined || shell.state === undefined ? undefined : shell.state.getSnapshot()?.draftRev
    if (typeof detect !== 'string' || typeof rev !== 'number') return false
    const at = detect.indexOf(entry.label, from)
    if (at < 0) return false
    const guard = beginWriteGuard(shell)
    let ok = false
    try {
      ok = writeSpan(shell, { start: at, end: at + entry.label.length, draftRev: rev }, held)
    } catch (error) {
      ok = false
    }
    if (!ok) guard.release()
    else if (typeof setTimeout === 'function') setTimeout(() => guard.release(), 0)
    return ok ? { at, end: at + held.length } : false
  }

  const pruneFolds = (sessionId, shell) => {
    const entries = entriesOf(sessionId)
    if (entries.length === 0) return
    const refs = liveFoldRefs(shell)
    const detect = shell === null || shell === undefined || shell.projection === null || shell.projection === undefined ? undefined : shell.projection.detectText
    let cursor = 0
    const kept = []
    for (const entry of entries) {
      if (entry.pending === true) { kept.push(entry); continue }
      const alive = refs !== null
        ? refs.has(entry.ref)
        : (typeof detect === 'string' && typeof entry.label === 'string' && detect.includes(entry.label))
      if (alive) { kept.push(entry); continue }
      const restored = restoreHeldTextOverLabel(shell, entry, cursor)
      if (restored !== false) cursor = restored.end
      retireRecord(entry.ref)
    }
    if (kept.length !== entries.length) {
      setEntries(sessionId, kept)
      persistStore()
    }
  }

  const insertFoldChip = async (shell, text, ref) => {
    foldTextByRef.set(ref, text)
    let held = text
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const live = shell === null || shell === undefined || shell.state === undefined ? undefined : shell.state.getSnapshot()
      if (live === undefined || live === null || typeof live.draftRev !== 'number') break
      const span = pastedRunSpan(shell, text, live.draftRev)
      if (span === null) {
        if (!(await settleTurn())) break
        continue
      }
      if (typeof span.text === 'string' && span.text !== '' && span.text !== text) {
        held = span.text
        foldTextByRef.set(ref, held)
      }
      const label = foldLabel(held, say)
      const reference = { source: SOURCE, ref, label, appearance: 'file', clipboardText: label }
      let applied = false
      try { applied = shell.insertReference(reference, span) === true } catch (error) { applied = false }
      if (applied) return { held, label }
      if (attempt < 7) {
        if (!(await settleTurn())) break
      }
    }
    foldTextByRef.delete(ref)
    return null
  }

  const foldCandidate = (sessionId, shell, text, pasteId) => {
    const key = keyOf(sessionId)
    if (key === null || typeof text !== 'string' || text === '') return
    if (utf8Bytes(text) < foldThreshold()) return
    if (entriesOf(sessionId).some((entry) => pasteId !== undefined && entry.pasteId === pasteId && (entry.pending === true || entry.chipInserted === true))) return
    foldSeq += 1
    const ref = key + ':' + utf8Bytes(text) + ':' + Date.now().toString(36) + ':' + foldSeq.toString(36)
    const label = foldLabel(text, say)
    const entry = { ref, pasteId, bytes: utf8Bytes(text), label, pending: true, chipInserted: false }
    setEntries(sessionId, [...entriesOf(sessionId), entry])
    const settle = async () => {
      if (!entriesOf(sessionId).some((item) => item.ref === ref)) return
      let inserted = null
      try { inserted = await insertFoldChip(shell, text, ref) } catch (error) { inserted = null }
      const live = entriesOf(sessionId)
      if (inserted === null) {
        setEntries(sessionId, live.filter((item) => item.ref !== ref))
        if (entriesOf(sessionId).length === 0) stopArmed(sessionId)
        if (getEnabled()) armRetry(sessionId, text, pasteId)
        return
      }
      const updated = live.map((item) => (
        item.ref === ref
          ? { ...item, text: inserted.held, label: inserted.label, bytes: utf8Bytes(inserted.held), pending: false, chipInserted: true }
          : item
      ))
      setEntries(sessionId, updated)
      stopArmed(sessionId)
      rememberRecord(ref, inserted.label, inserted.held)
    }
    if (typeof queueMicrotask === 'function') queueMicrotask(settle)
    else Promise.resolve().then(settle)
  }

  // ---- armed retry: if the composer is busy and refuses the chip, fold once it is free.
  const stopArmed = (sessionId) => {
    const key = keyOf(sessionId)
    if (key === null) return
    const item = armed.get(key)
    if (item === undefined) return
    armed.delete(key)
    if (item.timer !== null && typeof clearTimeout === 'function') clearTimeout(item.timer)
  }

  const armRetry = (sessionId, text, pasteId) => {
    const key = keyOf(sessionId)
    if (key === null || typeof text !== 'string' || text === '' || utf8Bytes(text) < foldThreshold()) return
    stopArmed(sessionId)
    retrySeq += 1
    armed.set(key, {
      sessionId,
      text,
      pasteId: pasteId === undefined ? 'rearm-' + retrySeq : pasteId,
      tries: 0,
      missing: 0,
      timer: null,
    })
    scheduleArmed(sessionId)
  }

  const scheduleArmed = (sessionId) => {
    const key = keyOf(sessionId)
    if (key === null) return
    const item = armed.get(key)
    if (item === undefined || typeof setTimeout !== 'function') return
    item.timer = setTimeout(() => {
      item.timer = null
      runArmed(sessionId).catch(() => { armed.delete(key) })
    }, ARMED_POLL_MS)
    if (item.timer !== null && typeof item.timer.unref === 'function') item.timer.unref()
  }

  const runArmed = async (sessionId) => {
    const key = keyOf(sessionId)
    if (key === null) return
    const item = armed.get(key)
    if (item === undefined) return
    item.tries += 1
    if (item.tries > ARMED_MAX_TRIES) { armed.delete(key); return }
    const entries = entriesOf(sessionId)
    if (entries.some((entry) => entry.pasteId === item.pasteId && (entry.pending === true || entry.chipInserted === true))) {
      armed.delete(key)
      return
    }
    const shell = shellOf(sessionId)
    const snapshot = shell === null || shell === undefined || shell.state === undefined ? undefined : shell.state.getSnapshot()
    if (snapshot === undefined || snapshot === null || typeof snapshot.draft !== 'string') {
      scheduleArmed(sessionId)
      return
    }
    const span = pastedRunSpan(shell, item.text, snapshot.draftRev)
    const busy = snapshot.phase !== undefined && snapshot.phase !== 'plain' && snapshot.phase !== 'claimed'
    if (span === null) {
      if (busy) { scheduleArmed(sessionId); return }
      item.missing += 1
      if (item.missing >= 30) { armed.delete(key); return }
      scheduleArmed(sessionId)
      return
    }
    item.missing = 0
    if (busy) { scheduleArmed(sessionId); return }
    armed.delete(key)
    foldCandidate(sessionId, shell, typeof span.text === 'string' && span.text !== '' ? span.text : item.text, item.pasteId)
  }

  // ---- popup editor
  const closeModal = () => {
    if (modal === null) return
    const current = modal
    modal = null
    try { current.close() } catch (error) { /* ignore */ }
  }

  const openFoldEditor = (sessionId, ref) => {
    let entry = entriesOf(sessionId).find((item) => item.ref === ref)
    const held = foldTextByRef.get(ref)
    if (typeof held !== 'string') return false
    if (entry === undefined) {
      // Restored after a reload: the chip came back from the persisted draft while
      // the in-memory fold list did not. Rebuild its entry from the held text.
      const stored = storedRecords.get(ref)
      if (stored !== undefined && stored.retiredAt !== undefined) {
        const { retiredAt, ...active } = stored
        storedRecords.set(ref, active)
        persistStore()
      }
      entry = {
        ref,
        label: stored !== undefined ? stored.label : '',
        bytes: utf8Bytes(held),
        text: held,
        chipInserted: true,
      }
      setEntries(sessionId, [...entriesOf(sessionId), entry])
    }
    if (typeof document === 'undefined' || document.body == null) return false
    if (styleNode === null) styleNode = ensureStyles()
    closeModal()

    const backdrop = el('div', 'dsu-pf-backdrop')
    const panel = el('div', 'dsu-pf-panel')
    panel.setAttribute('role', 'dialog')
    panel.setAttribute('aria-modal', 'true')

    const head = el('div', 'dsu-pf-head')
    const title = el('div', 'dsu-pf-title', fillTemplate(say('pasteFoldEditorTitle'), { chars: formatCount(held.length) }))
    const meta = el('div', 'dsu-pf-meta', fillTemplate(say('pasteFoldEditorMeta'), { lines: countLines(held), size: formatSize(utf8Bytes(held)) }))
    head.append(title, meta)

    const text = el('textarea', 'dsu-pf-text')
    text.value = held
    text.spellcheck = false

    const status = el('div', 'dsu-pf-status')
    const foot = el('div', 'dsu-pf-foot')
    const saveBtn = el('button', 'dsu-pf-btn dsu-pf-btn-primary', say('pasteFoldSave'))
    saveBtn.type = 'button'
    const expandBtn = el('button', 'dsu-pf-btn', say('pasteFoldExpand'))
    expandBtn.type = 'button'
    const deleteBtn = el('button', 'dsu-pf-btn dsu-pf-btn-danger', say('pasteFoldDelete'))
    deleteBtn.type = 'button'
    const spacer = el('div', 'dsu-pf-spacer')
    const closeBtn = el('button', 'dsu-pf-btn', say('pasteFoldClose'))
    closeBtn.type = 'button'
    foot.append(saveBtn, expandBtn, deleteBtn, spacer, closeBtn)

    panel.append(head, text, status, foot)
    backdrop.append(panel)

    const close = () => {
      document.removeEventListener('keydown', onKey, true)
      backdrop.remove()
      if (modal !== null && modal.backdrop === backdrop) modal = null
    }
    const fail = () => {
      status.textContent = say('pasteFoldExpandFailed')
      status.style.color = 'var(--dsw-alias-state-error-primary,#e5534b)'
    }
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      event.preventDefault()
      close()
    }
    const onBackdrop = (event) => { if (event.target === backdrop) close() }

    saveBtn.addEventListener('click', () => {
      const next = text.value
      foldTextByRef.set(ref, next)
      entry.text = next
      entry.bytes = utf8Bytes(next)
      rememberRecord(ref, entry.label, next)
      status.style.color = 'var(--dsw-alias-label-secondary,#9a9a9a)'
      status.textContent = say('pasteFoldSaved')
      meta.textContent = fillTemplate(say('pasteFoldEditorMeta'), { lines: countLines(next), size: formatSize(entry.bytes) })
      title.textContent = fillTemplate(say('pasteFoldEditorTitle'), { chars: formatCount(next.length) })
    })
    expandBtn.addEventListener('click', () => {
      const next = text.value
      foldTextByRef.set(ref, next)
      const shell = shellOf(sessionId)
      if (!writeInternal(shell, ref, next, true)) { fail(); return }
      removeEntry(sessionId, ref)
      retireRecord(ref)
      close()
    })
    deleteBtn.addEventListener('click', () => {
      const shell = shellOf(sessionId)
      if (!writeInternal(shell, ref, '', 'always')) { fail(); return }
      removeEntry(sessionId, ref)
      retireRecord(ref)
      close()
    })
    closeBtn.addEventListener('click', close)
    backdrop.addEventListener('mousedown', onBackdrop)
    document.addEventListener('keydown', onKey, true)

    document.body.appendChild(backdrop)
    modal = { backdrop, close }
    try { text.focus() } catch (error) { /* ignore */ }
    return true
  }

  // ---- draft watcher
  const stopWatcher = (key) => {
    const installed = watchers.get(key)
    if (installed === undefined) return
    watchers.delete(key)
    try { installed.stop() } catch (error) { /* ignore */ }
  }

  const watchDraft = (sessionId, shell) => {
    if (shell === undefined || shell === null || shell.state === undefined) return () => {}
    const store = shell.state
    const initial = store.getSnapshot()
    let previous = typeof initial?.draft === 'string' ? initial.draft : ''
    let lastRev = initial?.draftRev
    return store.subscribe(() => {
      const snapshot = store.getSnapshot()
      if (snapshot === undefined || snapshot === null) return
      const current = typeof snapshot.draft === 'string' ? snapshot.draft : ''
      if (consumeWriteGuard(store)) {
        previous = current
        lastRev = snapshot.draftRev
        return
      }
      const entries = entriesOf(sessionId)
      if (current === '' && entries.length > 0) {
        for (const entry of entries) retireRecord(entry.ref)
        setEntries(sessionId, [])
        persistStore()
        stopArmed(sessionId)
        previous = ''
        lastRev = snapshot.draftRev
        return
      }
      if (snapshot.draftRev !== undefined && snapshot.draftRev === lastRev) return
      lastRev = snapshot.draftRev
      const before = previous
      const run = insertedRun(before, current)
      const recorded = inbox.take(sessionId)
      pruneFolds(sessionId, shell)
      const reactivated = reactivateLive(shell)
      const candidate = recorded !== null && recorded !== undefined ? recorded.text : run
      previous = current
      // Undo brought a retired capsule back: it is already a live chip, never fold again.
      if (reactivated) return
      if (typeof candidate !== 'string' || candidate === '') return
      if (utf8Bytes(candidate) < foldThreshold()) return
      foldCandidate(sessionId, shell, candidate, recorded === null || recorded === undefined ? undefined : recorded.pasteId)
    })
  }

  const scheduleRetry = () => {
    if (typeof requestAnimationFrame !== 'function' || retryFrame !== null) return
    let ticks = 0
    const tick = () => {
      retryFrame = null
      ticks += 1
      if (ticks <= 120 || ticks % 20 === 0) {
        for (const sessionId of [...pendingSessions]) {
          if (tryInstall(sessionId)) pendingSessions.delete(sessionId)
        }
      }
      if (pendingSessions.size > 0) retryFrame = requestAnimationFrame(tick)
    }
    retryFrame = requestAnimationFrame(tick)
  }

  const tryInstall = (sessionId) => {
    const key = keyOf(sessionId)
    if (key === null) return false
    const shell = shellOf(sessionId)
    if (shell === null || shell.state === undefined) return false
    const installed = watchers.get(key)
    if (installed !== undefined && installed.shell === shell) return true
    if (installed !== undefined) stopWatcher(key)
    restoreStoredLabels(shell)
    pruneFolds(sessionId, shell)
    watchers.set(key, { sessionId, shell, stop: watchDraft(sessionId, shell) })
    return true
  }

  const ensureWatcher = (sessionId) => {
    if (sessionId === undefined || sessionId === null) return
    if (tryInstall(sessionId)) {
      pendingSessions.delete(sessionId)
      return
    }
    pendingSessions.add(sessionId)
    scheduleRetry()
  }

  const source = {
    trigger: '\u0000',
    name: SOURCE,
    showGroupTitle: false,
    candidates() { return Promise.resolve([]) },
    openReference(session, reference) {
      const sessionId = session === undefined || session === null ? undefined : session.sessionId
      if (sessionId === undefined || sessionId === null) return false
      if (reference === undefined || reference === null || typeof reference.ref !== 'string') return false
      return openFoldEditor(sessionId, reference.ref)
    },
    codec: {
      clipboardText(ref) {
        for (const entries of foldsBySession.values()) {
          const found = entries.find((entry) => entry.ref === ref)
          if (found !== undefined) return found.label
        }
        const stored = storedRecords.get(ref)
        return stored !== undefined ? stored.label : ''
      },
      serialize(ref) {
        const held = foldTextByRef.get(ref)
        if (held === undefined) return Promise.reject(new Error('dsh-sundry: pasted text "' + ref + '" is no longer held'))
        return Promise.resolve(held)
      },
    },
  }

  const onBeforeInput = (event) => {
    try {
      if (event.inputType === undefined || PASTE_INPUT_TYPES[event.inputType] !== true) return
      if (typeof Element === 'undefined' || !(event.target instanceof Element)) return
      if (event.target.closest('[data-composer-input]') === null) return
      const transfer = event.dataTransfer
      if (transfer === null || transfer === undefined) return
      const card = event.target.closest('[data-composer-card]')
      const sessionId = card === null ? undefined : (card.getAttribute('data-dsu-session') || card.getAttribute('data-composer-session') || undefined)
      const text = transfer.getData('text/plain')
      inbox.record(text, 'beforeinput', sessionId)
      if (sessionId !== undefined && utf8Bytes(text) >= foldThreshold()) ensureWatcher(sessionId)
    } catch (error) { /* observing must never disturb the editor */ }
  }

  const onPaste = (event) => {
    try {
      if (typeof Element === 'undefined' || !(event.target instanceof Element)) return
      if (event.target.closest('[data-composer-input]') === null) return
      const clipboard = event.clipboardData
      if (clipboard === null || clipboard === undefined) return
      for (let i = 0; i < clipboard.items.length; i += 1) {
        if (clipboard.items[i].kind === 'file') return
      }
      const card = event.target.closest('[data-composer-card]')
      const sessionId = card === null ? undefined : (card.getAttribute('data-dsu-session') || card.getAttribute('data-composer-session') || undefined)
      const text = clipboard.getData('text/plain')
      inbox.record(text, 'paste', sessionId)
      if (sessionId !== undefined && utf8Bytes(text) >= foldThreshold()) ensureWatcher(sessionId)
    } catch (error) { /* observing must never disturb the editor */ }
  }

  /** Put every held paste back into its composer before this feature goes away. */
  const expandAllFolds = () => {
    for (const [key, entries] of [...foldsBySession]) {
      const shell = shellOf(key)
      for (const entry of entries) {
        const held = foldTextByRef.get(entry.ref)
        if (typeof held !== 'string' || held === '') continue
        if (shell !== null && entry.pending !== true && writeInternal(shell, entry.ref, held, false)) {
          foldTextByRef.delete(entry.ref)
          storedRecords.delete(entry.ref)
        }
      }
    }
    persistStore()
  }

  const teardown = () => {
    if (!active) return
    active = false
    closeModal()
    expandAllFolds()
    if (retryFrame !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(retryFrame)
      retryFrame = null
    }
    pendingSessions.clear()
    for (const key of [...armed.keys()]) {
      const item = armed.get(key)
      if (item?.timer !== null && item?.timer !== undefined && typeof clearTimeout === 'function') clearTimeout(item.timer)
    }
    armed.clear()
    for (const key of [...watchers.keys()]) stopWatcher(key)
    for (const fn of disposers) {
      try { if (typeof fn === 'function') fn() } catch (error) { /* keep disposing */ }
    }
    disposers = []
    if (typeof document !== 'undefined') {
      document.removeEventListener('beforeinput', onBeforeInput, { capture: true })
      document.removeEventListener('paste', onPaste, { capture: true })
    }
    // Held texts stay in foldTextByRef / storedRecords: a chip that could not be
    // written back (composer not mounted) must still expand if the feature is re-enabled.
    foldsBySession.clear()
    inbox.reset()
    if (styleNode !== null) {
      try { styleNode.remove() } catch (error) { /* ignore */ }
      styleNode = null
    }
  }

  const apply = () => {
    if (!getEnabled()) {
      teardown()
      return
    }
    if (active) return
    active = true
    loadStore()
    if (styleNode === null) styleNode = ensureStyles()

    try {
      let inputTriggers = null
      try { inputTriggers = ctx.get?.('inputTriggers') ?? null } catch (error) { inputTriggers = null }
      if (inputTriggers === null) { try { inputTriggers = ctx.inputTriggers ?? null } catch (error) { inputTriggers = null } }
      if (inputTriggers !== null && typeof inputTriggers.registerSource === 'function') {
        const unregister = inputTriggers.registerSource(source)
        if (typeof unregister === 'function') disposers.push(unregister)
      }
    } catch (error) {
      console.error('[dsh-sundry] paste fold source failed:', error)
    }

    try {
      if (ctx.slots !== undefined && typeof ctx.slots.inject === 'function') {
        disposers.push(ctx.slots.inject('conversation.input.reference.icon', () => ctx.slots.register({
          name: 'conversation.input.reference.icon',
          key: SOURCE,
        }, PasteFoldIcon)))
        disposers.push(ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
          name: 'conversation.input.overlay',
          id: 'dsh-sundry-paste-fold',
          order: 20,
          inject: (sessionId) => ({ sessionId, onMount: ensureWatcher }),
        }, PasteFoldMount)))
      }
    } catch (error) {
      console.error('[dsh-sundry] paste fold slots failed:', error)
    }

    try {
      document.addEventListener('beforeinput', onBeforeInput, { capture: true })
      document.addEventListener('paste', onPaste, { capture: true })
      disposers.push(() => {
        document.removeEventListener('beforeinput', onBeforeInput, { capture: true })
        document.removeEventListener('paste', onPaste, { capture: true })
      })
    } catch (error) {
      console.error('[dsh-sundry] paste fold listeners failed:', error)
    }
  }

  return {
    apply,
    dispose: teardown,
    __internals: {
      source,
      foldTextByRef,
      foldsBySession,
      storedRecords,
      retireRecord,
      ensureWatcher,
      openFoldEditor,
      insertFoldChip,
      foldCandidate,
      pastedRunSpan,
    },
  }
}

export const __internals = {
  utf8Bytes,
  countLines,
  foldPreview,
  foldLabel,
  normalizations,
  insertedRun,
  detectSpanOfRef,
  liveFoldRefs,
  pastedRunSpan,
  writeOverChip,
  createPasteInbox,
  SOURCE,
  FOLD_BYTES,
  FOLD_MIN_BYTES,
  FOLD_MAX_BYTES,
  normalizeFoldBytes,
}
