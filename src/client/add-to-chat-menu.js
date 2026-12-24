// Native file-tab context-menu contribution that inserts an @file reference.
// This target only ever represents files; folder support lives in the better-sidebar action.
import { parseFileAddress, absoluteFilePath, formatFileMention, fileBaseName, AtGlyph } from './file-reference.js'

    export function registerAddToChatMenu(ctx, translate) {
      const disposers = []
      try {
        disposers.push(ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({
          name: 'contextMenu.icon', key: 'dsh-sundry.addToChat',
        }, AtGlyph)))
      } catch (error) {
        console.error('[dsh-sundry] add-to-chat icon failed:', error)
      }
      try {
        disposers.push(ctx.contextMenus.register({
          id: 'dsh-sundry.addToChat', target: 'tab', order: 300,
          resolve(target) {
            const parsed = parseFileAddress(target?.tab?.contentId)
            if (parsed === undefined) return []
            const { sessionId } = target
            const binding = ctx.sessions.binding(sessionId)
            if (binding === undefined) return []
            const path = absoluteFilePath(ctx.sessions, sessionId, parsed)
            const mention = formatFileMention(path)
            let input
            try { input = ctx.conversation.input.for(binding.ctx) } catch (error) { input = undefined }
            const editable = () => ctx.sessions.binding(sessionId) === binding
              && input !== undefined && input.canInsertReferences()
            return [{
              id: 'addToChat',
              label: translate('addToChat'),
              icon: { key: 'dsh-sundry.addToChat' },
              separatorBefore: true,
              disabled: mention === undefined || input === undefined || !editable(),
              failureLabel: translate('addToChatFailed'),
              run: () => {
                if (mention === undefined || input === undefined || !editable()) throw new Error('reference insertion unavailable')
                if (!input.addReferences([{
                  source: 'reference', ref: mention, label: fileBaseName(path),
                  appearance: 'file', clipboardText: mention,
                }])) throw new Error('reference insertion refused')
                input.focus()
              },
            }]
          },
        }))
      } catch (error) {
        console.error('[dsh-sundry] add-to-chat menu failed:', error)
      }
      return () => {
        for (const dispose of disposers) {
          try { if (typeof dispose === 'function') dispose() } catch (error) { /* keep disposing */ }
        }
      }
    }

    export function createAddToChatRuntime(ctx, translate, enabled) {
      let off = null
      const apply = () => {
        try {
          if (!enabled()) {
            if (off !== null) { off(); off = null }
            return
          }
          if (off !== null) return
          off = registerAddToChatMenu(ctx, translate)
        } catch (error) {
          console.error('[dsh-sundry] add-to-chat menu failed:', error)
        }
      }
      return {
        apply,
        dispose() {
          if (off === null) return
          try { off() } catch (error) { /* keep disposing */ }
          off = null
        },
      }
    }
