// dsh-sundry client entry: state, feature objects, and apply().
import { NS, VERSION, dictionaries } from './locales.js'
import { createDesktopQuickActions } from './desktop-menu.js'
import { createAddToChatRuntime } from './add-to-chat-menu.js'
import { registerBetterSidebarAction } from './better-sidebar-action.js'
import { createSettings } from './settings.js'

    const KEEPALIVE_STORAGE_KEY = 'dsh-sundry:terminal-keepalive'
    const QUICK_ACTIONS_STORAGE_KEY = 'dsh-sundry:desktop-quick-actions'
    const ADD_TO_CHAT_STORAGE_KEY = 'dsh-sundry:add-to-chat-menu'
    const BETTER_ADD_TO_CHAT_STORAGE_KEY = 'dsh-sundry:better-sidebar-add-to-chat'

    /** Read the stored switch state; defaults to off. */
    function readKeepaliveEnabled() {
      try {
        const stored = globalThis.localStorage?.getItem(KEEPALIVE_STORAGE_KEY)
        if (stored === '1') return true
        if (stored === '0') return false
      } catch (error) {
        // Storage unavailable: fall through to the default.
      }
      return false
    }

    let keepaliveEnabled = readKeepaliveEnabled()
    const keepaliveListeners = new Set()
    let keepaliveRuntime = null

    function subscribeKeepalive(listener) {
      keepaliveListeners.add(listener)
      return () => keepaliveListeners.delete(listener)
    }

    function setKeepaliveEnabled(next) {
      keepaliveEnabled = next === true
      try {
        globalThis.localStorage?.setItem(KEEPALIVE_STORAGE_KEY, keepaliveEnabled ? '1' : '0')
      } catch (error) {
        // Keep the in-memory choice even when storage is unavailable.
      }
      keepaliveRuntime?.apply()
      for (const listener of keepaliveListeners) listener()
    }

    /** Read the stored quick-actions switch state; defaults to on. */
    function readQuickActionsEnabled() {
      try {
        const stored = globalThis.localStorage?.getItem(QUICK_ACTIONS_STORAGE_KEY)
        if (stored === '1') return true
        if (stored === '0') return false
      } catch (error) {
        // Storage unavailable: fall through to the default.
      }
      return true
    }

    let quickActionsEnabled = readQuickActionsEnabled()
    const quickActionsListeners = new Set()
    let quickActionsRuntime = null

    function subscribeQuickActions(listener) {
      quickActionsListeners.add(listener)
      return () => quickActionsListeners.delete(listener)
    }

    function setQuickActionsEnabled(next) {
      quickActionsEnabled = next === true
      try {
        globalThis.localStorage?.setItem(QUICK_ACTIONS_STORAGE_KEY, quickActionsEnabled ? '1' : '0')
      } catch (error) {
        // Keep the in-memory choice even when storage is unavailable.
      }
      quickActionsRuntime?.apply()
      for (const listener of quickActionsListeners) listener()
    }

    /** Read the stored add-to-chat switch state; defaults to on. */
    function readAddToChatEnabled() {
      try {
        const stored = globalThis.localStorage?.getItem(ADD_TO_CHAT_STORAGE_KEY)
        if (stored === '1') return true
        if (stored === '0') return false
      } catch (error) {
        // Storage unavailable: fall through to the default.
      }
      return true
    }

    let addToChatEnabled = readAddToChatEnabled()
    const addToChatListeners = new Set()
    let addToChatRuntime = null

    function subscribeAddToChat(listener) {
      addToChatListeners.add(listener)
      return () => addToChatListeners.delete(listener)
    }

    function setAddToChatEnabled(next) {
      addToChatEnabled = next === true
      try {
        globalThis.localStorage?.setItem(ADD_TO_CHAT_STORAGE_KEY, addToChatEnabled ? '1' : '0')
      } catch (error) {
        // Keep the in-memory choice even when storage is unavailable.
      }
      addToChatRuntime?.apply()
      for (const listener of addToChatListeners) listener()
    }

    /** Read the stored better-sidebar add-to-chat switch state; defaults to on. */
    function readBetterSidebarAddEnabled() {
      try {
        const stored = globalThis.localStorage?.getItem(BETTER_ADD_TO_CHAT_STORAGE_KEY)
        if (stored === '1') return true
        if (stored === '0') return false
      } catch (error) {
        // Storage unavailable: fall through to the default.
      }
      return true
    }

    let betterSidebarAddEnabled = readBetterSidebarAddEnabled()
    const betterSidebarAddListeners = new Set()

    function subscribeBetterSidebarAdd(listener) {
      betterSidebarAddListeners.add(listener)
      return () => betterSidebarAddListeners.delete(listener)
    }

    function setBetterSidebarAddEnabled(next) {
      betterSidebarAddEnabled = next === true
      try {
        globalThis.localStorage?.setItem(BETTER_ADD_TO_CHAT_STORAGE_KEY, betterSidebarAddEnabled ? '1' : '0')
      } catch (error) {
        // Keep the in-memory choice even when storage is unavailable.
      }
      for (const listener of betterSidebarAddListeners) listener()
    }

    /**
     * Put `keepMounted` on the built-in terminal tab.
     *
     * The sidebar unmounts a tab body unless its type sets `keepMounted`, so
     * switching tabs or sessions tears down xterm, remounts it and replays the
     * whole screen snapshot. Setting the flag keeps the body mounted and skips
     * that replay. DSH 0.3.0 already keeps the model alive across unmounts, so
     * this is an experiment: hidden terminals keep writing output, which can
     * hurt when they are many or produce large output. The switch turns it off
     * and restores the definition's previous value.
     */

    const terminalKeepalive = {
      id: 'terminal-keepalive',
      titleKey: 'keepaliveName',
      noteKey: 'keepaliveNote',
      install(ctx) {
        const KIND = 'terminal'
        const log = (message) => console.info(`[dsh-sundry] terminal keepalive: ${message}`)
        let announced = false
        let original = null

        const restore = () => {
          if (original === null) return
          try {
            const { definition, hadOwn, value } = original
            if (original === null) return
            if (hadOwn) definition.keepMounted = value
            else delete definition.keepMounted
            original = null
            announced = false
            log('disabled, restored terminal tab definition')
          } catch (error) {
            console.error('[dsh-sundry] terminal keepalive restore failed:', error)
          }
        }

        const apply = () => {
          try {
            const registry = ctx.sidebarRightTabs
            const definition = registry === undefined ? undefined : registry.get(KIND)
            if (definition === undefined) return
            if (!keepaliveEnabled) {
              restore()
              return
            }
            if (definition.keepMounted === true) {
              if (!announced) {
                announced = true
                log('built-in terminal tab already keepMounted')
              }
              return
            }
            if (original === null || original.definition !== definition) {
              original = {
                definition,
                hadOwn: Object.prototype.hasOwnProperty.call(definition, 'keepMounted'),
                value: definition.keepMounted,
              }
            }
            definition.keepMounted = true
            announced = true
            log('built-in terminal tab keepMounted -> true')
          } catch (error) {
            console.error('[dsh-sundry] terminal keepalive failed:', error)
          }
        }

        // The built-in terminal type may register after this plugin applies:
        // try once now, then follow the registry until the type shows up.
        apply()
        const registry = ctx.sidebarRightTabs
        const subscribe = registry === undefined ? undefined : registry.subscribe
        const off = typeof subscribe === 'function' ? subscribe.call(registry, apply) : undefined
        const runtime = { apply }
        keepaliveRuntime = runtime
        return () => {
          if (typeof off === 'function') off()
          restore()
          if (keepaliveRuntime === runtime) keepaliveRuntime = null
        }
      },
    }

    /** Host route, token header, and polling shape for the desktop quick actions. */

    const addToChatMenu = {
      id: 'add-to-chat',
      titleKey: 'addToChatName',
      noteKey: 'addToChatNote',
      toggleTitleKeys: ['addToChatToggleOn', 'addToChatToggleOff'],
      enabled: () => addToChatEnabled,
      subscribe: subscribeAddToChat,
      setEnabled: setAddToChatEnabled,
      install(ctx, translate) {
          const runtime = createAddToChatRuntime(ctx, translate, () => addToChatEnabled)
        addToChatRuntime = runtime
        runtime.apply()
        return () => {
          runtime.dispose()
          if (addToChatRuntime === runtime) addToChatRuntime = null
        }
      },
    }

    /**
     * The better-sidebar-only row. Kept as its own feature because it can only
     * register when dsh-better-sidebar is installed: the service may load after
     * this plugin, so the install waits for `betterSidebar`.
     */

    const betterSidebarAddToChat = {
      id: 'better-sidebar-add-to-chat',
      titleKey: 'betterAddToChatName',
      noteKey: 'betterAddToChatNote',
      toggleTitleKeys: ['betterAddToChatToggleOn', 'betterAddToChatToggleOff'],
      enabled: () => betterSidebarAddEnabled,
      subscribe: subscribeBetterSidebarAdd,
      setEnabled: setBetterSidebarAddEnabled,
      install(ctx, translate) {
        let offAction = null
        let disposed = false
        let stopWait
        try {
          stopWait = ctx.inject(['betterSidebar'], (betterCtx) => {
            if (disposed) return
            try {
              offAction = registerBetterSidebarAction(betterCtx, translate, () => betterSidebarAddEnabled)
            } catch (error) {
              console.error('[dsh-sundry] better-sidebar add-to-chat failed:', error)
            }
          })
        } catch (error) {
          console.error('[dsh-sundry] better-sidebar inject failed:', error)
        }
        return () => {
          disposed = true
          const release = (handle) => {
            try {
              if (typeof handle === 'function') handle()
              else if (handle && typeof handle.dispose === 'function') handle.dispose()
            } catch (error) { /* keep disposing */ }
          }
          release(stopWait)
          release(offAction)
          offAction = null
        }
      },
    }


    const desktopQuickActions = {
      id: 'desktop-quick-actions',
      titleKey: 'quickActionsName',
      noteKey: 'quickActionsNote',
      toggleTitleKeys: ['quickActionsToggleOn', 'quickActionsToggleOff'],
      enabled: () => quickActionsEnabled,
      subscribe: subscribeQuickActions,
      setEnabled: setQuickActionsEnabled,
      install(ctx, translate) {
        const runtime = createDesktopQuickActions({
          translate,
          getEnabled: () => quickActionsEnabled,
          subscribe: subscribeQuickActions,
        })
        const offLocale = typeof ctx.locale?.subscribe === 'function'
          ? ctx.locale.subscribe(() => runtime.apply())
          : undefined
        quickActionsRuntime = runtime
        return () => {
          if (typeof offLocale === 'function') offLocale()
          runtime.dispose()
          if (quickActionsRuntime === runtime) quickActionsRuntime = null
        }
      },
      settingsRow: true,
    }

    /** Everything this plugin adds. New features go here, nowhere else. */

    const features = [terminalKeepalive, desktopQuickActions, addToChatMenu, betterSidebarAddToChat]

const settingsStates = {
  keepalive: { enabled: () => keepaliveEnabled, subscribe: subscribeKeepalive, setEnabled: setKeepaliveEnabled },
  quickActions: { enabled: () => quickActionsEnabled, subscribe: subscribeQuickActions, setEnabled: setQuickActionsEnabled },
  addToChat: { enabled: () => addToChatEnabled, subscribe: subscribeAddToChat, setEnabled: setAddToChatEnabled },
  betterSidebar: { enabled: () => betterSidebarAddEnabled, subscribe: subscribeBetterSidebarAdd, setEnabled: setBetterSidebarAddEnabled },
}
const SundrySection = createSettings({ features, states: settingsStates, version: VERSION })

export const plugin = {
      inject: ['locale', 'slots', 'sidebarRightTabs', 'contextMenus', 'conversation', 'sessions'],
      apply(ctx) {
        let t = (key) => dictionaries.zh[key] ?? dictionaries.en[key] ?? key
        ctx.effect(() => ctx.locale.register(NS, dictionaries), 'dsh-sundry: locale')
        try {
          t = ctx.locale.bind(NS)
        } catch (error) {
          // Keep the built-in fallback dictionary.
        }
        const translate = (key) => {
          try {
            return t(key)
          } catch (error) {
            return dictionaries.zh[key] ?? dictionaries.en[key] ?? key
          }
        }

        for (const feature of features) {
          ctx.effect(() => {
            const dispose = feature.install(ctx, translate)
            return typeof dispose === 'function' ? dispose : () => {}
          }, `dsh-sundry: ${feature.id}`)
        }

        ctx.effect(() => ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'dsh-sundry',
          order: 65,
          label: () => translate('pluginName'),
          locale: NS,
        }, SundrySection)), 'dsh-sundry: settings section')
      },
    }
