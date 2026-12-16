// dsh-better-sidebar file-tree action that inserts an @file reference.
import React from 'react'
import { insertFileReference, AtGlyph } from './file-reference.js'

const h = React.createElement

export function registerBetterSidebarAction(ctx, translate, when) {
  const service = ctx.betterSidebar
  if (service === undefined || typeof service.registerFileAction !== 'function') return () => {}
  return service.registerFileAction({
    id: 'dsh-sundry:add-to-chat-reference',
    label: () => translate('addToChatRef'),
    icon: (size) => h(AtGlyph, { size }),
    order: 30,
    dirs: false,
    when,
    run: ({ path, sessionId, fail }) => {
      try {
        if (sessionId === undefined) throw new Error(translate('addToChatNoSession'))
        insertFileReference(ctx, sessionId, path)
      } catch (error) {
        fail(error instanceof Error ? error.message : String(error))
      }
    },
  })
}
