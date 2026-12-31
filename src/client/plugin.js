// dsh-sundry client entry: state, feature objects, and apply().
import { NS, VERSION, dictionaries } from './locales.js'
import { createDesktopQuickActions } from './desktop-menu.js'
import { createAddToChatRuntime } from './add-to-chat-menu.js'
import { registerBetterSidebarAction } from './better-sidebar-action.js'
import { createGithubOverviewRuntime } from './github-overview.js'
import { createSettings } from './settings.js'
import { createPasteFoldRuntime, FOLD_BYTES, normalizeFoldBytes } from './paste-fold.js'

    const KEEPALIVE_STORAGE_KEY = 'dsh-sundry:terminal-keepalive'
    const QUICK_ACTIONS_STORAGE_KEY = 'dsh-sundry:desktop-quick-actions'
    const ADD_TO_CHAT_STORAGE_KEY = 'dsh-sundry:add-to-chat-menu'
    const BETTER_ADD_TO_CHAT_STORAGE_KEY = 'dsh-sundry:better-sidebar-add-to-chat'
    const GITHUB_OVERVIEW_STORAGE_KEY = 'dsh-sundry:github-overview'
    const GITHUB_OVERVIEW_LEFT_STORAGE_KEY = 'dsh-sundry:github-overview:left'
    const GITHUB_OVERVIEW_RIGHT_STORAGE_KEY = 'dsh-sundry:github-overview:right'
    const PASTE_FOLD_STORAGE_KEY = 'dsh-sundry:paste-fold'
    const PASTE_FOLD_THRESHOLD_STORAGE_KEY = 'dsh-sundry:paste-fold-threshold'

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

    /** Read the stored GitHub overview switches. The parent defaults off; child sides default on. */
    function readGithubOverviewEnabled() {
      try {
        const stored = globalThis.localStorage?.getItem(GITHUB_OVERVIEW_STORAGE_KEY)
        if (stored === '1') return true
        if (stored === '0') return false
      } catch (error) {
        // Storage unavailable: fall through to the default.
      }
      return false
    }

    function readGithubOverviewLeftEnabled() {
      try {
        const stored = globalThis.localStorage?.getItem(GITHUB_OVERVIEW_LEFT_STORAGE_KEY)
        if (stored === '1') return true
        if (stored === '0') return false
      } catch (error) {
        // Storage unavailable: fall through to the default.
      }
      return true
    }

    function readGithubOverviewRightEnabled() {
      try {
        const stored = globalThis.localStorage?.getItem(GITHUB_OVERVIEW_RIGHT_STORAGE_KEY)
        if (stored === '1') return true
        if (stored === '0') return false
      } catch (error) {
        // Storage unavailable: fall through to the default.
      }
      return true
    }

    let githubOverviewEnabled = readGithubOverviewEnabled()
    let githubOverviewLeftEnabled = readGithubOverviewLeftEnabled()
    let githubOverviewRightEnabled = readGithubOverviewRightEnabled()
    const githubOverviewListeners = new Set()
    let githubOverviewRuntime = null
    let githubOverviewRuntimeUsers = 0

    function subscribeGithubOverview(listener) {
      githubOverviewListeners.add(listener)
      return () => githubOverviewListeners.delete(listener)
    }

    function writeGithubOverviewSides() {
      try {
        globalThis.localStorage?.setItem(GITHUB_OVERVIEW_LEFT_STORAGE_KEY, githubOverviewLeftEnabled ? '1' : '0')
        globalThis.localStorage?.setItem(GITHUB_OVERVIEW_RIGHT_STORAGE_KEY, githubOverviewRightEnabled ? '1' : '0')
      } catch (error) {
        // Keep the in-memory choices even when storage is unavailable.
      }
    }

    function setGithubOverviewEnabled(next) {
      githubOverviewEnabled = next === true
      try {
        globalThis.localStorage?.setItem(GITHUB_OVERVIEW_STORAGE_KEY, githubOverviewEnabled ? '1' : '0')
      } catch (error) {
        // Keep the in-memory choice even when storage is unavailable.
      }
      if (githubOverviewEnabled) {
        githubOverviewLeftEnabled = true
        githubOverviewRightEnabled = true
        writeGithubOverviewSides()
      }
      githubOverviewRuntime?.apply()
      for (const listener of githubOverviewListeners) listener()
    }

    function setGithubOverviewLeftEnabled(next) {
      githubOverviewLeftEnabled = next === true
      writeGithubOverviewSides()
      githubOverviewRuntime?.apply()
      for (const listener of githubOverviewListeners) listener()
    }

    function setGithubOverviewRightEnabled(next) {
      githubOverviewRightEnabled = next === true
      writeGithubOverviewSides()
      githubOverviewRuntime?.apply()
      for (const listener of githubOverviewListeners) listener()
    }

    /** Parent and child switches share one polling runtime. */
    function acquireGithubOverviewRuntime(ctx, translate) {
      if (githubOverviewRuntime === null) {
        githubOverviewRuntime = createGithubOverviewRuntime({
          ctx,
          translate,
          getEnabled: () => githubOverviewEnabled && (githubOverviewLeftEnabled || githubOverviewRightEnabled),
          getShowLeft: () => githubOverviewEnabled && githubOverviewLeftEnabled,
          getShowRight: () => githubOverviewEnabled && githubOverviewRightEnabled,
        })
      }
      githubOverviewRuntimeUsers += 1
      return githubOverviewRuntime
    }

    function releaseGithubOverviewRuntime(runtime) {
      githubOverviewRuntimeUsers = Math.max(0, githubOverviewRuntimeUsers - 1)
      if (githubOverviewRuntimeUsers === 0 && githubOverviewRuntime === runtime) {
        runtime.dispose()
        githubOverviewRuntime = null
      }
    }

    /** Long-paste folding defaults on: a huge paste becomes one editable capsule. */
    function readPasteFoldEnabled() {
      try {
        const stored = globalThis.localStorage?.getItem(PASTE_FOLD_STORAGE_KEY)
        if (stored === '1') return true
        if (stored === '0') return false
      } catch (error) {
        // Storage unavailable: fall through to the default.
      }
      return true
    }

    function readPasteFoldThreshold() {
      try {
        const stored = globalThis.localStorage?.getItem(PASTE_FOLD_THRESHOLD_STORAGE_KEY)
        if (stored !== null && stored !== undefined && stored !== '') return normalizeFoldBytes(stored)
      } catch (error) {
        // Storage unavailable: fall through to the default.
      }
      return FOLD_BYTES
    }

    let pasteFoldEnabled = readPasteFoldEnabled()
    let pasteFoldThreshold = readPasteFoldThreshold()
    const pasteFoldListeners = new Set()
    let pasteFoldRuntime = null

    function subscribePasteFold(listener) {
      pasteFoldListeners.add(listener)
      return () => pasteFoldListeners.delete(listener)
    }

    function setPasteFoldEnabled(next) {
      pasteFoldEnabled = next === true
      try {
        globalThis.localStorage?.setItem(PASTE_FOLD_STORAGE_KEY, pasteFoldEnabled ? '1' : '0')
      } catch (error) {
        // Keep the in-memory choice even when storage is unavailable.
      }
      pasteFoldRuntime?.apply()
      for (const listener of pasteFoldListeners) listener()
    }

    function setPasteFoldThreshold(next) {
      const normalized = normalizeFoldBytes(next)
      pasteFoldThreshold = normalized
      try {
        globalThis.localStorage?.setItem(PASTE_FOLD_THRESHOLD_STORAGE_KEY, String(normalized))
      } catch (error) {
        // Keep the in-memory choice even when storage is unavailable.
      }
      for (const listener of pasteFoldListeners) listener()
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
          stopWait = ctx.inject(['betterSidebar', 'sessions', 'conversation'], (betterCtx) => {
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


    /**
     * Global GitHub overview: a parent switch controls the feature, with two
     * child switches for the left-sidebar entry and the right-sidebar tab. The
     * children default on; turning the parent on resets both to on.
     */
    const githubOverview = {
      id: 'github-overview',
      titleKey: 'githubOverviewName',
      noteKey: 'githubOverviewNote',
      toggleTitleKeys: ['githubOverviewToggleOn', 'githubOverviewToggleOff'],
      enabled: () => githubOverviewEnabled,
      subscribe: subscribeGithubOverview,
      setEnabled: setGithubOverviewEnabled,
      settingsRow: true,
      install(ctx, translate) {
        const runtime = acquireGithubOverviewRuntime(ctx, translate)
        runtime.apply()
        return () => { releaseGithubOverviewRuntime(runtime) }
      },
    }

    /** Huge pasted text folds into one native reference capsule; click opens a viewer/editor. */
    const pasteFold = {
      id: 'paste-fold',
      titleKey: 'pasteFoldName',
      noteKey: 'pasteFoldNote',
      toggleTitleKeys: ['pasteFoldToggleOn', 'pasteFoldToggleOff'],
      enabled: () => pasteFoldEnabled,
      subscribe: subscribePasteFold,
      setEnabled: setPasteFoldEnabled,
      install(ctx, translate) {
        const runtime = createPasteFoldRuntime(ctx, translate, () => pasteFoldEnabled, () => pasteFoldThreshold)
        pasteFoldRuntime = runtime
        runtime.apply()
        return () => {
          runtime.dispose()
          if (pasteFoldRuntime === runtime) pasteFoldRuntime = null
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

    const features = [terminalKeepalive, desktopQuickActions, addToChatMenu, betterSidebarAddToChat, githubOverview, pasteFold]

const settingsStates = {
  keepalive: { enabled: () => keepaliveEnabled, subscribe: subscribeKeepalive, setEnabled: setKeepaliveEnabled },
  quickActions: { enabled: () => quickActionsEnabled, subscribe: subscribeQuickActions, setEnabled: setQuickActionsEnabled },
  addToChat: { enabled: () => addToChatEnabled, subscribe: subscribeAddToChat, setEnabled: setAddToChatEnabled },
  betterSidebar: { enabled: () => betterSidebarAddEnabled, subscribe: subscribeBetterSidebarAdd, setEnabled: setBetterSidebarAddEnabled },
  githubOverview: { enabled: () => githubOverviewEnabled, subscribe: subscribeGithubOverview, setEnabled: setGithubOverviewEnabled },
  githubLeft: { enabled: () => githubOverviewLeftEnabled, subscribe: subscribeGithubOverview, setEnabled: setGithubOverviewLeftEnabled },
  githubRight: { enabled: () => githubOverviewRightEnabled, subscribe: subscribeGithubOverview, setEnabled: setGithubOverviewRightEnabled },
  pasteFold: { enabled: () => pasteFoldEnabled, subscribe: subscribePasteFold, setEnabled: setPasteFoldEnabled, threshold: () => pasteFoldThreshold, setThreshold: setPasteFoldThreshold },
}
const SundrySection = createSettings({ features, states: settingsStates, version: VERSION })

const FEATURE_DEPENDENCIES = {
  'terminal-keepalive': ['sidebarRightTabs'],
  'add-to-chat': ['contextMenus', 'conversation', 'sessions'],
  'github-overview': ['sidebarRightTabs', 'sidebarRight', 'conversation', 'sessions', 'layout', 'uiWorkspace', 'workspaces'],
  'paste-fold': ['conversation', 'inputTriggers'],
}

function releaseFeatureHandle(handle) {
  try {
    if (typeof handle === 'function') handle()
    else if (handle && typeof handle.dispose === 'function') handle.dispose()
  } catch (error) {
    // Keep disposing the remaining handles.
  }
}

/**
 * Install a feature only while its optional client services exist. A missing
 * service disables that feature instead of rejecting the whole plugin.
 */
function installFeature(ctx, feature, translate) {
  const dependencies = FEATURE_DEPENDENCIES[feature.id]
  if (dependencies === undefined || dependencies.length === 0) return feature.install(ctx, translate)

  let featureDispose = null
  let disposed = false
  let stopInject = null
  try {
    stopInject = ctx.inject(dependencies, (featureCtx) => {
      if (disposed) return
      try {
        if (featureDispose !== null) releaseFeatureHandle(featureDispose)
        const installed = feature.install(featureCtx, translate)
        if (typeof installed === 'function') {
          featureCtx.effect(() => installed, `dsh-sundry: ${feature.id}`)
          featureDispose = null
        } else {
          featureDispose = installed ?? null
        }
      } catch (error) {
        console.error(`[dsh-sundry] ${feature.id} install failed:`, error)
      }
    })
  } catch (error) {
    console.error(`[dsh-sundry] ${feature.id} inject failed:`, error)
  }

  return () => {
    disposed = true
    releaseFeatureHandle(featureDispose)
    featureDispose = null
    releaseFeatureHandle(stopInject)
    stopInject = null
  }
}

export const plugin = {
      inject: ['locale', 'slots'],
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
            const dispose = installFeature(ctx, feature, translate)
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
