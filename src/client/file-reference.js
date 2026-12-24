// Shared @-reference helpers (address parsing, path resolve, mention grammar, the @ glyph).
import React from 'react'

const h = React.createElement

    export function parseFileAddress(address) {
      const PREFIX = 'dsh-resource://file/'
      if (typeof address !== 'string' || !address.startsWith(PREFIX)) return undefined
      try {
        const end = address.search(/[?#]/)
        const parts = address.slice(PREFIX.length, end === -1 ? undefined : end).split('/')
        const scope = parts[0]
        const rest = parts.slice(1)
        if (scope === 'session') {
          const id = rest[0]
          const segments = rest.slice(1)
          if (id === undefined || id === '' || segments.length === 0) return undefined
          return { scope: 'session', sessionId: decodeURIComponent(id), path: segments.map(decodeURIComponent).join('/') }
        }
        if (scope === 'absolute') {
          const unc = rest[0] === '' && rest.length > 1
          const segments = (unc ? rest.slice(1) : rest).map(decodeURIComponent)
          if (segments.length === 0 || segments[0] === '') return undefined
          if (unc) return { scope: 'absolute', path: '//' + segments.join('/') }
          return { scope: 'absolute', path: /^[A-Za-z]:$/.test(segments[0]) ? segments.join('/') : '/' + segments.join('/') }
        }
        return undefined
      } catch (error) {
        return undefined
      }
    }

    /** The projected working directory of a Session, as the client knows it. */
    export function sessionDirectory(sessions, sessionId) {
      try {
        const live = sessions.binding(sessionId)?.session?.projections?.faceOf?.('workingDirectory')?.getSnapshot?.()
        if (typeof live === 'string') return live
      } catch (error) { /* fall through to the list snapshot */ }
      try {
        const state = sessions.list.getSnapshot()
        const read = (values) => (values && typeof values === 'object') ? Reflect.get(values, 'workingDirectory') : undefined
        const projected = read(state.projectionsBySession?.[sessionId]?.values)
        if (typeof projected === 'string') return projected
        const fromRow = read(state.byId?.[sessionId]?.projectionValues)
        if (typeof fromRow === 'string') return fromRow
        const cwd = state.byId?.[sessionId]?.cwd
        if (typeof cwd === 'string') return cwd
      } catch (error) { /* unknown directory */ }
      return undefined
    }

    /** Absolute `/`-separated path named by a parsed file address. */
    export function absoluteFilePath(sessions, sessionId, parsed) {
      if (parsed.scope === 'absolute') return parsed.path
      const normalized = parsed.path.replace(/\\/g, '/')
      if (/^[A-Za-z]:\//.test(normalized) || normalized.startsWith('/') || normalized.startsWith('//')) return normalized
      const directory = sessionDirectory(sessions, sessionId)
      if (directory === undefined || directory === '') return normalized
      return directory.replace(/\\/g, '/').replace(/\/+$/, '') + '/' + normalized.replace(/^(?:\.\/)+/, '')
    }

    /** `@path` text for a file or directory, quoted when needed; undefined when unrepresentable. */
    export function formatFileMention(path, kind = 'file') {
      if (typeof path !== 'string' || path === '') return undefined
      const target = kind === 'directory' ? `${path.replace(/[\\/]+$/, '')}/` : path
      if (/[\u0000-\u001f\u007f-\u009f"]/u.test(target)) return undefined
      return /\s/u.test(target) ? `@"${target}"` : `@${target}`
    }

    /** The last path segment, used as the reference chip label. */
    export function fileBaseName(path) {
      const normalized = String(path).replace(/\\/g, '/').replace(/\/+$/, '')
      const slash = normalized.lastIndexOf('/')
      return slash < 0 ? normalized : normalized.slice(slash + 1)
    }

    /** The `@` glyph used as the icon of every add-to-chat entry. */

    export function AtGlyph(props) {
      const size = (props && Number(props.size)) || 14
      return h('span', {
        style: {
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: size, height: size, fontSize: size, fontWeight: 400, lineHeight: 1,
        },
      }, '@')
    }

    /**
     * Insert a file or folder as an `@` reference chip into its Session draft
     * without sending, mirroring the built-in file-menu reference insertion.
     */

    export function insertFileReference(ctx, sessionId, rawPath, isDirectory = false) {
      const path = String(rawPath).replace(/\\/g, '/')
      const mention = formatFileMention(path, isDirectory ? 'directory' : 'file')
      if (mention === undefined) throw new Error('path cannot be written as an @ reference')
      const binding = ctx.sessions.binding(sessionId)
      if (binding === undefined) throw new Error('session is not open')
      const input = ctx.conversation.input.for(binding.ctx)
      if (!input.canInsertReferences()) throw new Error('the draft cannot take references right now')
      if (!input.addReferences([{
        source: 'reference', ref: mention,
        label: isDirectory ? `${fileBaseName(path)}/` : fileBaseName(path),
        appearance: isDirectory ? 'folder' : 'file', clipboardText: mention,
      }])) throw new Error('the editor refused the reference')
      input.focus()
    }
