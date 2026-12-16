/**
 * dsh-sundry — client half.
 *
 * One bundle, many small features. A feature is a `{ id, install }` entry in
 * `features`; `install(ctx, t)` runs inside `apply` and returns a dispose
 * function. Features never share state, so one that fails (or a host that lost
 * an extension point) cannot keep the others from mounting.
 *
 * The plugin renders a collection overview as a Settings section, so the bundle
 * has a visible surface even while no feature is enabled. Each feature has a
 * switch; its state is stored in localStorage.
 *
 * @module dsh-sundry/client
 */
window.__ModuleLoader__.load({
  id: 'dsh-sundry',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'dshPersonal'

    /** Keep in step with package.json when releasing. */
    const VERSION = '1.3.8'
    const KEEPALIVE_STORAGE_KEY = 'dsh-sundry:terminal-keepalive'
    const QUICK_ACTIONS_STORAGE_KEY = 'dsh-sundry:desktop-quick-actions'
    const ADD_TO_CHAT_STORAGE_KEY = 'dsh-sundry:add-to-chat-menu'
    const BETTER_ADD_TO_CHAT_STORAGE_KEY = 'dsh-sundry:better-sidebar-add-to-chat'

    const dictionaries = {
      zh: {
        pluginName: '小插件合集',
        version: '版本',
        features: '功能',
        emptyTitle: '暂无启用功能',
        emptyBody: '以后每个小功能会在这里单独列出，可以逐项开关。',
        keepaliveName: '内置终端保活',
        keepaliveNote: '实验功能：给内置 terminal tab 补 keepMounted，切会话/切 tab 时不再卸载 xterm、不再重放快照。代价：隐藏的终端仍会接收并写入输出，建议只开少量终端、命令输出不要太大；如出现卡顿请关闭本开关。',
        quickActionsName: '桌面快捷操作',
        quickActionsNote: '在 Windows 桌面端顶部菜单栏追加「工具」菜单，提供刷新 DSH 与重启 DSH。刷新只重载页面；重启会结束整个应用并重新打开，运行中的任务会被中断。',
        quickActionsToggleOn: '点击关闭桌面快捷操作',
        quickActionsToggleOff: '点击开启桌面快捷操作',
        toggleOnTitle: '点击关闭内置终端保活',
        toggleOffTitle: '点击开启内置终端保活',
        quickActionsMenu: '工具',
        quickRefresh: '刷新 DSH',
        quickRestart: '重启 DSH',
        restartConfirm: '重启 DeepSeek Harness 会结束整个应用并重新打开，运行中的任务会被中断。继续？',
        restartProgress: '正在重启 DeepSeek Harness…',
        restartRelaunched: 'DeepSeek Harness 已重新打开。',
        restartCancelled: '重启已取消：应用没有退出。',
        restartLaunchFailed: '应用已退出，但没能自动重新打开；请手动启动 DeepSeek Harness。',
        restartTimeout: '等待重启超时，请检查应用状态。',
        restartUnreachable: '无法连接 DSH Host，重启通道不可用。',
        restartUnsupportedDesktop: '当前不是桌面端，不能重启应用。',
        restartUnsupportedMissingApp: '找不到 DeepSeek Harness 可执行文件，不能重启应用。',
        restartBusy: '已有重启正在进行，请稍候。',
        restartFailed: '重启失败',
        addToChat: '添加到对话',
        addToChatFailed: '无法把该文件加入对话',
        addToChatName: '右键添加到对话',
        addToChatNote: '在 DSH 原生右侧栏「文件标签页」右键菜单里加一条「添加到对话」：把该文件作为 @引用插入它所属会话的输入框，不发送。草稿不可编辑时置灰。',
        addToChatToggleOn: '点击关闭右键添加到对话',
        addToChatToggleOff: '点击开启右键添加到对话',
        addToChatRef: '添加到对话（@引用）',
        addToChatNoSession: '没有可用的会话',
        betterAddToChatName: 'better-sidebar 添加到对话（@引用）',
        betterAddToChatNote: '仅当装了 dsh-better-sidebar 才有用：在它的文件树右键菜单里加一条「添加到对话（@引用）」，插入真正的 @文件 引用。没装则本项不显示条目。',
        betterAddToChatToggleOn: '点击关闭 better-sidebar 添加到对话',
        betterAddToChatToggleOff: '点击开启 better-sidebar 添加到对话',
        close: '关闭',
        footer: '需要 DSH 0.3.0 及以上。',
      },
      en: {
        pluginName: 'Sundry plugins',
        version: 'Version',
        features: 'Features',
        emptyTitle: 'No feature enabled',
        emptyBody: 'Each small tweak will be listed here on its own row with its own switch.',
        keepaliveName: 'Built-in terminal keepalive',
        keepaliveNote: 'Experimental: sets keepMounted on the built-in terminal tab so switching sessions or tabs no longer unmounts xterm or replays the screen snapshot. Tradeoff: hidden terminals still receive and write output; keep few terminals open and avoid very large command output, and turn this switch off if it stutters.',
        quickActionsName: 'Desktop quick actions',
        quickActionsNote: 'Adds a Tools menu to the Windows desktop title bar with Reload DSH and Restart DSH. Reload only refreshes the page; Restart ends and reopens the whole app, interrupting running tasks.',
        quickActionsToggleOn: 'Click to turn off desktop quick actions',
        quickActionsToggleOff: 'Click to turn on desktop quick actions',
        toggleOnTitle: 'Click to turn off built-in terminal keepalive',
        toggleOffTitle: 'Click to turn on built-in terminal keepalive',
        quickActionsMenu: 'Tools',
        quickRefresh: 'Reload DSH',
        quickRestart: 'Restart DSH',
        restartConfirm: 'Restarting DeepSeek Harness closes and reopens the whole app. Running tasks will be interrupted. Continue?',
        restartProgress: 'Restarting DeepSeek Harness…',
        restartRelaunched: 'DeepSeek Harness has reopened.',
        restartCancelled: 'Restart cancelled: the app did not exit.',
        restartLaunchFailed: 'The app exited but could not reopen automatically; start DeepSeek Harness manually.',
        restartTimeout: 'Timed out waiting for the restart; check the app.',
        restartUnreachable: 'Cannot reach the DSH Host; the restart channel is unavailable.',
        restartUnsupportedDesktop: 'This is not the desktop app, so it cannot be restarted.',
        restartUnsupportedMissingApp: 'Cannot locate the DeepSeek Harness executable, so it cannot be restarted.',
        restartBusy: 'A restart is already in progress. Please wait.',
        restartFailed: 'Restart failed',
        addToChat: 'Add to chat',
        addToChatFailed: 'Could not add this file to the chat',
        addToChatName: 'Add to chat on tab menu',
        addToChatNote: 'Adds an "Add to chat" row to the DSH native right sidebar file tab menu: inserts the file as an @ reference into its Session draft without sending. Greyed out while the draft cannot take references.',
        addToChatToggleOn: 'Click to turn off the tab-menu add to chat',
        addToChatToggleOff: 'Click to turn on the tab-menu add to chat',
        addToChatRef: 'Add to chat (@ reference)',
        addToChatNoSession: 'No session available',
        betterAddToChatName: 'better-sidebar add to chat (@ reference)',
        betterAddToChatNote: 'Only useful with dsh-better-sidebar installed: adds an "Add to chat (@ reference)" row to its file tree menu that inserts a real @file reference. Without that plugin, nothing is contributed.',
        betterAddToChatToggleOn: 'Click to turn off the better-sidebar add to chat',
        betterAddToChatToggleOff: 'Click to turn on the better-sidebar add to chat',
        close: 'Close',
        footer: 'Requires DSH 0.3.0 or later.',
      },
    }

    /** Read the stored switch state; defaults to on. */
    function readKeepaliveEnabled() {
      try {
        const stored = globalThis.localStorage?.getItem(KEEPALIVE_STORAGE_KEY)
        if (stored === '1') return true
        if (stored === '0') return false
      } catch (error) {
        // Storage unavailable: fall through to the default.
      }
      return true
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
    const DESKTOP_ROUTE = '/api/dsh-sundry/desktop'
    const RESTART_HEADER = 'x-dsh-sundry-restart-key'
    const QUICK_MENU_ID = 'dsh-sundry-desktop-menu'
    const QUICK_STYLE_ID = 'dsh-sundry-desktop-menu-style'
    const QUICK_TOAST_CLASS = 'dsh-sundry-restart-toast'

    function endpointUrl(search = '') {
      try {
        const base = typeof document !== 'undefined' && document.baseURI ? document.baseURI : 'http://localhost'
        const normalized = base.endsWith('/') ? base : `${base}/`
        return `${new URL(DESKTOP_ROUTE.slice(1), normalized).href}${search}`
      } catch (error) {
        return `${DESKTOP_ROUTE}${search}`
      }
    }

    async function fetchQuickStatus() {
      try {
        const response = await fetch(endpointUrl('?action=status'), {
          method: 'GET', cache: 'no-store', headers: { accept: 'application/json' },
        })
        if (!response.ok) return null
        const payload = await response.json()
        return typeof payload?.token === 'string' ? payload : null
      } catch (error) {
        return null
      }
    }

    async function requestQuickRestart(token) {
      try {
        const response = await fetch(endpointUrl('?action=restart'), {
          method: 'POST', cache: 'no-store',
          headers: { accept: 'application/json', [RESTART_HEADER]: token },
        })
        const payload = await response.json().catch(() => ({}))
        if (response.ok && payload.ok === true) return { ok: true }
        return {
          ok: false,
          error: payload.error ?? `http-${response.status}`,
          detail: payload.detail,
          reason: payload.reason,
        }
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) }
      }
    }

    /**
     * Native-looking tools menu injected into the Desktop title bar.
     *
     * The "应用"/"编辑" buttons live in a closed-shadow implementation owned by
     * Electron's preload; the host node's shadow root is open, so this feature
     * appends one button after them and keeps the official buttons unchanged.
     */
    function createDesktopQuickActions({ translate, getEnabled, subscribe }) {
      let active = null
      let hostObserver = null
      let cleanup = []
      let barListener = null
      let enabled = getEnabled()
      let toastState = null
      let pollTimer = null
      let pollStartedAt = 0
      let stopped = false

      const ensureStyles = () => {
        if (typeof document === 'undefined') return
        if (document.getElementById(QUICK_STYLE_ID) !== null) return
        const style = document.createElement('style')
        style.id = QUICK_STYLE_ID
        // Tag the sheet as ours so theme plugins that "park" untagged style
        // elements (dsh-claude-style marks them as foreign sheets) leave it
        // alone and can tell it apart from their own chrome.
        style.dataset.plugin = 'dsh-sundry'
        style.textContent = `
          /*
           * The 应用 / 编辑 caption menus are real Windows popup menus
           * (Electron Menu.popup). Mirror that look: opaque system surface,
           * Segoe UI / YaHei UI text, tight rows and flush hover fill. Do not
           * take theme-web tokens here: a skin plugin may restyle them into
           * glass and a web font, which the native caption menu never uses.
           * prefers-color-scheme follows Electron nativeTheme, the same source
           * that paints the native caption menus, so light/dark matches them.
           */
          .dsh-sundry-desktop-menu-popover {
            --dsh-sundry-menu-surface: #f9f9f9;
            --dsh-sundry-menu-fg: #1a1a1a;
            --dsh-sundry-menu-hover: #e5e5e5;
            box-sizing: border-box; position: fixed; z-index: 1100;
            width: max-content; min-width: min(110px, 100vw - 24px);
            max-width: min(360px, 100vw - 24px);
            padding: 10px 0; display: flex; flex-direction: column; gap: 0;
            border: 0; border-radius: 8px;
            background: var(--dsh-sundry-menu-surface);
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
            color: var(--dsh-sundry-menu-fg);
            font-family: "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", system-ui, sans-serif;
            font-size: 12px; line-height: 17px;
            user-select: none;
            -webkit-app-region: no-drag;
          }
          @media (prefers-color-scheme: dark) {
            .dsh-sundry-desktop-menu-popover {
              --dsh-sundry-menu-surface: #1f1f1f;
              --dsh-sundry-menu-fg: #ffffff;
              --dsh-sundry-menu-hover: #363635;
              box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
            }
          }
          .dsh-sundry-desktop-menu-popover button[role="menuitem"] {
            display: flex; align-items: center; width: 100%;
            min-height: 28px; padding: 4px 20px;
            text-align: left; border: 0; border-radius: 0;
            background: transparent; color: inherit;
            font: inherit; font-size: 12px; line-height: 17px;
            cursor: default; outline: none; white-space: nowrap;
          }
          .dsh-sundry-desktop-menu-popover button[role="menuitem"]:hover,
          .dsh-sundry-desktop-menu-popover button[role="menuitem"]:focus-visible {
            background: var(--dsh-sundry-menu-hover);
          }
          .dsh-sundry-restart-toast {
            position: fixed; z-index: 10001; right: 20px; bottom: 20px;
            width: min(380px, calc(100vw - 40px)); padding: 14px 16px;
            display: flex; flex-direction: column; gap: 8px;
            border-radius: var(--dsw-radius-md, 10px);
            border: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,0.1));
            background: var(--dsw-menu-surface-fill, var(--dsw-alias-bg-overlay, #1e1e22));
            box-shadow: var(--dsw-elevation-prominent, 0 14px 34px rgba(0,0,0,0.36));
            color: var(--dsw-alias-label-primary, #fff);
            font-family: var(--dsw-font-family, sans-serif); font-size: 13px; line-height: 19px;
          }
          .dsh-sundry-restart-toast[data-tone="error"] {
            border-color: var(--dsw-alias-state-error-primary, #ff6b6b);
          }
          .dsh-sundry-restart-toast-title { font-weight: 600; }
          .dsh-sundry-restart-toast-body {
            color: var(--dsw-alias-label-secondary, #a1a1a6); overflow-wrap: anywhere;
          }
          .dsh-sundry-restart-toast-action {
            align-self: flex-end; height: 26px; padding: 0 10px;
            border-radius: var(--dsw-radius-sm, 6px);
            border: 1px solid var(--dsw-alias-border-l2, rgba(255,255,255,0.14));
            background: transparent; color: inherit; font: inherit; font-size: 12px; cursor: pointer;
          }
        `
        document.head.append(style)
      }

      const closeMenu = (restoreFocus = false) => {
        if (active === null) return
        const { popover, button, onPointerDown, onKeyDown } = active
        active = null
        popover.remove()
        button.setAttribute('aria-expanded', 'false')
        document.removeEventListener('pointerdown', onPointerDown, true)
        window.removeEventListener('keydown', onKeyDown, true)
        if (restoreFocus && button.isConnected) button.focus()
      }

      const closeToast = () => {
        if (toastState === null) return
        toastState.card.remove()
        if (pollTimer !== null) window.clearInterval(pollTimer)
        pollTimer = null
        toastState = null
      }

      const unmountMenu = () => {
        closeMenu()
        const host = document.querySelector('[data-windows-menu]')
        const root = host?.shadowRoot
        const button = root?.querySelector(`#${QUICK_MENU_ID}`)
        if (button) {
          const wasTabStop = button.tabIndex === 0
          button.remove()
          if (wasTabStop) {
            const first = root.querySelector('button:not([disabled])')
            if (first) {
              root.querySelectorAll('button').forEach((item) => { item.tabIndex = item === first ? 0 : -1 })
            }
          }
        }
        if (barListener !== null) {
          barListener.bar.removeEventListener('keydown', barListener.fn, true)
          barListener = null
        }
      }

      const setToast = (title, body, tone = 'info') => {
        if (toastState === null) {
          ensureStyles()
          const card = document.createElement('div')
          card.className = QUICK_TOAST_CLASS
          card.setAttribute('role', 'status')
          card.setAttribute('aria-live', 'polite')
          const titleEl = document.createElement('div')
          titleEl.className = 'dsh-sundry-restart-toast-title'
          const bodyEl = document.createElement('div')
          bodyEl.className = 'dsh-sundry-restart-toast-body'
          const actionEl = document.createElement('button')
          actionEl.type = 'button'
          actionEl.className = 'dsh-sundry-restart-toast-action'
          actionEl.textContent = translate('close')
          actionEl.hidden = true
          actionEl.addEventListener('click', closeToast)
          card.append(titleEl, bodyEl, actionEl)
          document.body.append(card)
          toastState = { card, titleEl, bodyEl, actionEl }
        }
        toastState.titleEl.textContent = title
        toastState.bodyEl.textContent = body ?? ''
        toastState.bodyEl.hidden = body === undefined || body === ''
        toastState.card.dataset.tone = tone
        toastState.actionEl.hidden = tone !== 'error'
      }

      const unsupportedText = (reason) => reason === 'desktop-only'
        ? translate('restartUnsupportedDesktop')
        : translate('restartUnsupportedMissingApp')

      const watchRestart = () => {
        pollStartedAt = Date.now()
        const tick = async () => {
          if (stopped) return
          if (Date.now() - pollStartedAt > 90_000) {
            if (pollTimer !== null) window.clearInterval(pollTimer)
            pollTimer = null
            setToast(translate('restartTimeout'), undefined, 'error')
            return
          }
          const status = await fetchQuickStatus()
          if (stopped || status === null) return
          if (status.phase === 'relaunched') {
            if (pollTimer !== null) window.clearInterval(pollTimer)
            pollTimer = null
            setToast(translate('restartRelaunched'))
          } else if (status.phase === 'cancelled') {
            if (pollTimer !== null) window.clearInterval(pollTimer)
            pollTimer = null
            setToast(translate('restartCancelled'), status.detail, 'error')
          } else if (status.phase === 'launch-failed') {
            if (pollTimer !== null) window.clearInterval(pollTimer)
            pollTimer = null
            setToast(translate('restartLaunchFailed'), status.detail, 'error')
          } else if (status.phase === 'quitting' || status.phase === 'starting') {
            setToast(translate('restartProgress'))
          }
        }
        pollTimer = window.setInterval(() => { void tick() }, 700)
      }

      const restart = async () => {
        const status = await fetchQuickStatus()
        if (status === null) {
          setToast(translate('restartFailed'), translate('restartUnreachable'), 'error')
          return
        }
        if (!status.canRestart) {
          setToast(translate('restartFailed'), unsupportedText(status.reason), 'error')
          return
        }
        if (!window.confirm(translate('restartConfirm'))) return
        setToast(translate('restartProgress'))
        const outcome = await requestQuickRestart(status.token)
        if (!outcome.ok) {
          const detail = outcome.error === 'busy'
            ? translate('restartBusy')
            : outcome.reason
              ? unsupportedText(outcome.reason)
              : outcome.detail ?? outcome.error ?? ''
          setToast(translate('restartFailed'), detail, 'error')
          return
        }
        watchRestart()
      }

      const refresh = () => {
        try {
          window.location.reload()
        } catch (error) {
          console.error('[dsh-sundry] desktop refresh failed:', error)
        }
      }

      const getMenuItems = () => [
        { id: 'reload', label: translate('quickRefresh'), action: refresh },
        { id: 'restart', label: translate('quickRestart'), action: () => void restart() },
      ]

      const openMenu = (button) => {
        if (active !== null && active.button === button) {
          closeMenu(true)
          return
        }
        closeMenu()
        ensureStyles()
        const popover = document.createElement('div')
        popover.className = 'dsh-sundry-desktop-menu-popover'
        popover.setAttribute('role', 'menu')
        popover.tabIndex = -1
        const items = getMenuItems()
        for (const item of items) {
          const entry = document.createElement('button')
          entry.type = 'button'
          entry.setAttribute('role', 'menuitem')
          entry.textContent = item.label
          entry.addEventListener('click', (event) => {
            event.preventDefault()
            event.stopPropagation()
            closeMenu()
            setTimeout(() => { void Promise.resolve(item.action()).catch(() => {}) }, 10)
          })
          popover.append(entry)
        }
        document.body.append(popover)
        const rect = button.getBoundingClientRect()
        const box = popover.getBoundingClientRect()
        let left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - box.width - 8))
        // Native Windows menus open flush under the caption button (the
        // 应用/编辑 IPC passes rect.bottom), not with a web-menu gap.
        let top = rect.bottom
        if (top + box.height > window.innerHeight - 8) top = Math.max(8, rect.top - box.height)
        popover.style.left = `${Math.round(left)}px`
        popover.style.top = `${Math.round(top)}px`
        button.setAttribute('aria-expanded', 'true')
        const entries = Array.from(popover.querySelectorAll('button[role="menuitem"]'))
        const focusAt = (index) => {
          if (entries.length === 0) return
          entries[Math.max(0, Math.min(index, entries.length - 1))].focus()
        }
        const onPointerDown = (event) => {
          const path = typeof event.composedPath === 'function' ? event.composedPath() : []
          if (path.includes(popover) || path.includes(button)) return
          closeMenu()
        }
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            closeMenu(true)
            return
          }
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
            event.preventDefault()
            const index = entries.indexOf(document.activeElement)
            if (event.key === 'Home') focusAt(0)
            else if (event.key === 'End') focusAt(entries.length - 1)
            else focusAt(index + (event.key === 'ArrowDown' ? 1 : -1))
          }
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        window.addEventListener('keydown', onKeyDown, true)
        active = { popover, button, onPointerDown, onKeyDown }
        popover.focus()
      }

      const mountMenu = () => {
        if (stopped || !enabled || typeof document === 'undefined') return
        const host = document.querySelector('[data-windows-menu]')
        if (!host || host.shadowRoot === null) return
        const bar = host.shadowRoot.querySelector('[role="menubar"]')
        if (!bar) return
        const existing = bar.querySelector(`#${QUICK_MENU_ID}`)
        if (existing) {
          const label = translate('quickActionsMenu')
          if (existing.textContent !== label) existing.textContent = label
          return
        }
        ensureStyles()
        const button = document.createElement('button')
        button.type = 'button'
        button.id = QUICK_MENU_ID
        button.setAttribute('role', 'menuitem')
        button.setAttribute('aria-haspopup', 'menu')
        button.setAttribute('aria-expanded', 'false')
        button.tabIndex = -1
        button.textContent = translate('quickActionsMenu')
        // Follow the official caption buttons: a press should not pull focus
        // out of the editor behind the title bar.
        button.addEventListener('pointerdown', (event) => { event.preventDefault() })
        button.addEventListener('mousedown', (event) => { event.preventDefault() })
        button.addEventListener('click', (event) => {
          event.preventDefault()
          event.stopPropagation()
          openMenu(button)
        })
        button.addEventListener('keydown', (event) => {
          if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            event.stopPropagation()
            openMenu(button)
            const entries = active?.popover.querySelectorAll('button[role="menuitem"]')
            if (entries && entries.length > 0) entries[0].focus()
          } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault()
            event.stopPropagation()
            const official = Array.from(bar.querySelectorAll('button:not(#' + QUICK_MENU_ID + ')'))
            const target = event.key === 'ArrowLeft'
              ? official[official.length - 1] ?? official[0]
              : official[0]
            if (target) {
              bar.querySelectorAll('button').forEach((item) => { item.tabIndex = item === target ? 0 : -1 })
              target.focus()
            }
          }
        })
        bar.append(button)
        // The official handler cycles its own two buttons. Bridge the ends to
        // this appended button so the whole menubar is one keyboard sequence.
        const onBarKeyDown = (event) => {
          const target = event.target
          const official = Array.from(bar.querySelectorAll('button:not(#' + QUICK_MENU_ID + ')'))
          if (official.length === 0) return
          if (event.key === 'ArrowRight' && target === official[official.length - 1]) {
            event.preventDefault()
            event.stopImmediatePropagation()
            bar.querySelectorAll('button').forEach((item) => { item.tabIndex = item === button ? 0 : -1 })
            button.focus()
          } else if (event.key === 'ArrowLeft' && target === official[0]) {
            event.preventDefault()
            event.stopImmediatePropagation()
            bar.querySelectorAll('button').forEach((item) => { item.tabIndex = item === button ? 0 : -1 })
            button.focus()
          }
        }
        if (barListener !== null) barListener.bar.removeEventListener('keydown', barListener.fn, true)
        bar.addEventListener('keydown', onBarKeyDown, true)
        barListener = { bar, fn: onBarKeyDown }
      }

      const apply = () => {
        const next = getEnabled()
        enabled = next
        if (!next) {
          unmountMenu()
          closeToast()
          return
        }
        mountMenu()
      }

      ensureStyles()
      mountMenu()
      hostObserver = new MutationObserver(() => { mountMenu() })
      if (typeof document !== 'undefined') {
        hostObserver.observe(document.body, { childList: true })
        const onFullscreen = () => { if (document.documentElement.hasAttribute('data-fullscreen')) closeMenu() }
        const fullscreenObserver = new MutationObserver(onFullscreen)
        fullscreenObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-fullscreen'] })
        cleanup.push(() => fullscreenObserver.disconnect())
      }
      cleanup.push(subscribe(apply))
      cleanup.push(() => hostObserver?.disconnect())
      cleanup.push(() => closeMenu())
      cleanup.push(() => closeToast())
      cleanup.push(() => {
        if (barListener !== null) {
          barListener.bar.removeEventListener('keydown', barListener.fn, true)
          barListener = null
        }
      })
      cleanup.push(() => document.getElementById(QUICK_STYLE_ID)?.remove())
      cleanup.push(unmountMenu)
      return {
        apply,
        dispose() {
          stopped = true
          for (const dispose of cleanup) {
            try { dispose() } catch (error) { /* keep cleaning up */ }
          }
          cleanup = []
        },
      }
    }

    /** Parse a `dsh-resource://file/…` address into its scope and decoded path. */
    function parseFileAddress(address) {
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
    function sessionDirectory(sessions, sessionId) {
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
    function absoluteFilePath(sessions, sessionId, parsed) {
      if (parsed.scope === 'absolute') return parsed.path
      const normalized = parsed.path.replace(/\\/g, '/')
      if (/^[A-Za-z]:\//.test(normalized) || normalized.startsWith('/') || normalized.startsWith('//')) return normalized
      const directory = sessionDirectory(sessions, sessionId)
      if (directory === undefined || directory === '') return normalized
      return directory.replace(/\\/g, '/').replace(/\/+$/, '') + '/' + normalized.replace(/^(?:\.\/)+/, '')
    }

    /** `@path` text, quoted when the path has whitespace; undefined when unrepresentable. */
    function formatFileMention(path) {
      if (typeof path !== 'string' || path === '') return undefined
      if (/[\u0000-\u001f\u007f-\u009f"]/u.test(path)) return undefined
      return /\s/u.test(path) ? `@"${path}"` : `@${path}`
    }

    /** The last path segment, used as the reference chip label. */
    function fileBaseName(path) {
      const normalized = String(path).replace(/\\/g, '/').replace(/\/+$/, '')
      const slash = normalized.lastIndexOf('/')
      return slash < 0 ? normalized : normalized.slice(slash + 1)
    }

    /** The `@` glyph used as the icon of every add-to-chat entry. */
    function AtGlyph(props) {
      const size = (props && Number(props.size)) || 14
      return h('span', {
        style: {
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: size, height: size, fontSize: size, fontWeight: 400, lineHeight: 1,
        },
      }, '@')
    }

    /**
     * Add a 添加到对话 row to the native context menu of every open file tab,
     * mirroring the built-in file-menu reference insertion: it inserts an
     * `@file` reference chip into that Session's draft without sending.
     */
    function registerAddToChatMenu(ctx, translate) {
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

    /** Insert an `@file` reference for an absolute path into one Session's draft. */
    function insertFileReference(ctx, sessionId, rawPath) {
      const path = String(rawPath).replace(/\\/g, '/')
      const mention = formatFileMention(path)
      if (mention === undefined) throw new Error('path cannot be written as an @ reference')
      const binding = ctx.sessions.binding(sessionId)
      if (binding === undefined) throw new Error('session is not open')
      const input = ctx.conversation.input.for(binding.ctx)
      if (!input.canInsertReferences()) throw new Error('the draft cannot take references right now')
      if (!input.addReferences([{
        source: 'reference', ref: mention, label: fileBaseName(path),
        appearance: 'file', clipboardText: mention,
      }])) throw new Error('the editor refused the reference')
      input.focus()
    }

    /**
     * Contribute an `@`-reference "添加到对话" row to dsh-better-sidebar's file
     * tree through its public `registerFileAction`. The plugin's own row appends
     * a plain path; this one mints a real `@file` reference chip.
     */
    function registerBetterSidebarAction(ctx, translate) {
      const service = ctx.betterSidebar
      if (service === undefined || typeof service.registerFileAction !== 'function') return () => {}
      return service.registerFileAction({
        id: 'dsh-sundry:add-to-chat-reference',
        label: () => translate('addToChatRef'),
        icon: (size) => h(AtGlyph, { size }),
        order: 30,
        dirs: false,
        when: () => betterSidebarAddEnabled,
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

    /** Runtime that installs or removes the tab-menu contribution as the switch flips. */
    function createAddToChatRuntime(ctx, translate) {
      let off = null
      const apply = () => {
        try {
          if (!addToChatEnabled) {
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

    const addToChatMenu = {
      id: 'add-to-chat',
      titleKey: 'addToChatName',
      noteKey: 'addToChatNote',
      toggleTitleKeys: ['addToChatToggleOn', 'addToChatToggleOff'],
      enabled: () => addToChatEnabled,
      subscribe: subscribeAddToChat,
      setEnabled: setAddToChatEnabled,
      install(ctx, translate) {
        const runtime = createAddToChatRuntime(ctx, translate)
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
              offAction = registerBetterSidebarAction(betterCtx, translate)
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

    const S = {
      root: {
        display: 'flex', flexDirection: 'column', gap: '20px',
        padding: '4px 0 0', color: 'var(--dsw-alias-label-primary)', fontSize: '13px', lineHeight: 1.5,
      },
      head: { display: 'flex', alignItems: 'baseline', gap: '10px', flexWrap: 'wrap' },
      title: { fontSize: '16px', fontWeight: 600, margin: 0 },
      version: {
        fontSize: '11px', color: 'var(--dsw-alias-label-secondary)',
        background: 'var(--dsw-alias-bg-layer-2)', border: '1px solid var(--dsw-alias-border-l1)',
        borderRadius: '999px', padding: '1px 8px', whiteSpace: 'nowrap',
      },
      heading: {
        fontSize: '11px', fontWeight: 500, letterSpacing: '0.04em', textTransform: 'uppercase',
        color: 'var(--dsw-alias-label-secondary)', margin: '0 0 8px',
      },
      section: { display: 'flex', flexDirection: 'column' },
      empty: {
        border: '1px dashed var(--dsw-alias-border-l1)', borderRadius: '10px',
        padding: '18px 16px', textAlign: 'center', color: 'var(--dsw-alias-label-secondary)',
      },
      emptyTitle: { margin: '0 0 4px', fontWeight: 500, color: 'var(--dsw-alias-label-primary)' },
      emptyBody: { margin: 0, fontSize: '12px' },
      list: { display: 'flex', flexDirection: 'column', gap: '2px' },
      row: {
        display: 'flex', alignItems: 'center', gap: '10px',
        padding: '10px 12px', borderRadius: '8px',
        border: '1px solid rgba(128,128,128,0.18)',
      },
      rowMain: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' },
      rowName: { fontSize: '13px', fontWeight: 600 },
      rowNote: { fontSize: '11.5px', color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.45 },
      // Same switch geometry and colors as dsh-lazy-mount.
      switch: {
        width: 38,
        height: 22,
        borderRadius: 11,
        border: 'none',
        padding: 0,
        position: 'relative',
        cursor: 'pointer',
        flexShrink: 0,
        transition: 'background 0.18s',
      },
      knob: {
        position: 'absolute',
        top: 2,
        left: 0,
        width: 18,
        height: 18,
        borderRadius: 9,
        background: '#fff',
        transition: 'transform 0.18s',
        display: 'block',
      },
      footer: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)', margin: 0 },
    }

    function FeatureRow({ t, feature, enabled, onToggle }) {
      const titleKey = enabled
        ? (feature.toggleTitleKeys?.[0] ?? 'toggleOnTitle')
        : (feature.toggleTitleKeys?.[1] ?? 'toggleOffTitle')
      return h('div', { style: S.row }, [
        h('div', { key: 'main', style: S.rowMain }, [
          h('span', { key: 'name', style: S.rowName }, t(feature.titleKey)),
          h('span', { key: 'note', style: S.rowNote }, t(feature.noteKey)),
        ]),
        h('button', {
          key: 'switch',
          type: 'button',
          role: 'switch',
          'aria-checked': enabled,
          'aria-label': t(feature.titleKey),
          title: t(titleKey),
          onClick: onToggle,
          style: { ...S.switch, background: enabled ? '#4d6bfe' : 'rgba(128,128,128,0.35)' },
        }, h('span', {
          style: { ...S.knob, transform: enabled ? 'translateX(18px)' : 'translateX(2px)' },
        })),
      ])
    }

    function SundryPanel({ t }) {
      const [keepalive, setKeepalive] = React.useState(() => keepaliveEnabled)
      const [quickActions, setQuickActions] = React.useState(() => quickActionsEnabled)
      const [addToChat, setAddToChat] = React.useState(() => addToChatEnabled)
      const [betterAdd, setBetterAdd] = React.useState(() => betterSidebarAddEnabled)
      React.useEffect(() => subscribeKeepalive(() => setKeepalive(keepaliveEnabled)), [])
      React.useEffect(() => subscribeQuickActions(() => setQuickActions(quickActionsEnabled)), [])
      React.useEffect(() => subscribeAddToChat(() => setAddToChat(addToChatEnabled)), [])
      React.useEffect(() => subscribeBetterSidebarAdd(() => setBetterAdd(betterSidebarAddEnabled)), [])
      const switchOf = (feature) => {
        if (feature.id === 'desktop-quick-actions') return [quickActions, setQuickActionsEnabled]
        if (feature.id === 'add-to-chat') return [addToChat, setAddToChatEnabled]
        if (feature.id === 'better-sidebar-add-to-chat') return [betterAdd, setBetterSidebarAddEnabled]
        return [keepalive, setKeepaliveEnabled]
      }
      const isEnabled = (feature) => Boolean(switchOf(feature)[0])
      const toggle = (feature) => {
        const [value, set] = switchOf(feature)
        set(!value)
      }
      return h('div', { style: S.root }, [
        h('div', { key: 'head', style: S.head }, [
          h('h2', { key: 'title', style: S.title }, t('pluginName')),
          h('span', { key: 'version', style: S.version }, `${t('version')} ${VERSION}`),
        ]),
        h('div', { key: 'features', style: S.section }, [
          h('p', { key: 'heading', style: S.heading }, `${t('features')} · ${features.length}`),
          features.length === 0
            ? h('div', { key: 'empty', style: S.empty }, [
                h('p', { key: 'title', style: S.emptyTitle }, t('emptyTitle')),
                h('p', { key: 'body', style: S.emptyBody }, t('emptyBody')),
              ])
            : h('div', { key: 'list', style: S.list }, features.map((feature) => h(FeatureRow, {
                key: feature.id,
                t,
                feature,
                enabled: isEnabled(feature),
                onToggle: () => toggle(feature),
              }))),
        ]),
        h('p', { key: 'footer', style: S.footer }, t('footer')),
      ])
    }

    /** Translate without the locale service, used only when the slot supplies no `t`. */
    function fallbackTranslate() {
      let lang = 'en'
      try {
        if (/^zh/i.test(navigator.language || '')) lang = 'zh'
      } catch (error) {
        // Keep English.
      }
      const dict = dictionaries[lang] ?? dictionaries.en
      return (key) => dict[key] ?? dictionaries.en[key] ?? key
    }

    /** settings.section renders this entry; the slot passes `t` when it has a locale. */
    function SundrySection(props) {
      const t = typeof props.t === 'function' ? props.t : fallbackTranslate()
      return h(SundryPanel, { t })
    }

    return {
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
  },
})
