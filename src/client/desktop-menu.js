// Windows desktop title-bar "工具" menu (Reload / Restart / DSH release notes).

    const DESKTOP_ROUTE = '/api/dsh-sundry/desktop'
    const RESTART_HEADER = 'x-dsh-sundry-restart-key'
    const QUICK_MENU_ID = 'dsh-sundry-desktop-menu'
    const QUICK_STYLE_ID = 'dsh-sundry-desktop-menu-style'
    const QUICK_TOAST_CLASS = 'dsh-sundry-restart-toast'
    const DSH_RELEASES_URL = 'https://github.com/deepseek-ai/deepseek-harness/releases'

    function dshBootVersion() {
      try {
        const version = globalThis.__DSH_BOOT__?.release?.version
        return typeof version === 'string' ? version.trim() : ''
      } catch (error) {
        return ''
      }
    }

    /** Release notes for the running DSH version (`dsh-vX.Y.Z` tag); releases list when unknown. */
    function dshReleaseNotesUrl() {
      const clean = dshBootVersion().replace(/^v/i, '')
      if (clean === '') return DSH_RELEASES_URL
      return `${DSH_RELEASES_URL}/tag/${encodeURIComponent('dsh-v' + clean)}`
    }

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
    export function createDesktopQuickActions({ translate, getEnabled, subscribe }) {
      let active = null
      let hostObserver = null
      let cleanup = []
      let barListener = null
      let enabled = getEnabled()
      let toastState = null
      let pollTimer = null
      let pollStartedAt = 0
      let stopped = false
      let mountQueued = false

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
          #dsh-sundry-desktop-menu-popover {
            --dsh-sundry-menu-surface: #f9f9f9;
            --dsh-sundry-menu-fg: #1a1a1a;
            --dsh-sundry-menu-hover: #e5e5e5;
            box-sizing: border-box !important; position: fixed; z-index: 1100;
            outline: none !important; outline-offset: 0 !important;
            width: max-content !important; min-width: min(110px, 100vw - 24px) !important;
            max-width: min(360px, 100vw - 24px) !important;
            padding: 10px 0 !important; display: flex !important; flex-direction: column !important; gap: 0 !important;
            border: 0 !important; border-radius: 8px !important;
            background: var(--dsh-sundry-menu-surface) !important;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18) !important;
            color: var(--dsh-sundry-menu-fg) !important;
            font-family: "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", system-ui, sans-serif !important;
            font-size: 12px !important; line-height: 17px !important;
            letter-spacing: normal !important; text-shadow: none !important;
            user-select: none !important; overflow: visible !important;
            -webkit-app-region: no-drag;
          }
          @media (prefers-color-scheme: dark) {
            #dsh-sundry-desktop-menu-popover {
              --dsh-sundry-menu-surface: #1f1f1f;
              --dsh-sundry-menu-fg: #ffffff;
              --dsh-sundry-menu-hover: #363635;
              box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4) !important;
            }
          }
          #dsh-sundry-desktop-menu-popover button[role="menuitem"] {
            display: flex !important; align-items: center !important; width: 100% !important;
            min-height: 28px !important; height: auto !important; padding: 4px 20px !important; margin: 0 !important;
            text-align: left !important; border: 0 !important; border-radius: 0 !important;
            background: transparent !important; color: inherit !important;
            font-family: inherit !important; font-size: 12px !important; font-weight: 400 !important; line-height: 17px !important;
            letter-spacing: normal !important; text-shadow: none !important; box-shadow: none !important; transform: none !important;
            cursor: default !important; outline: none !important; white-space: nowrap !important;
          }
          #dsh-sundry-desktop-menu-popover button[role="menuitem"]:hover,
          #dsh-sundry-desktop-menu-popover button[role="menuitem"]:focus-visible {
            background: var(--dsh-sundry-menu-hover) !important;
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
      const forceImportant = (element, props) => {
        for (const [prop, value] of Object.entries(props)) element.style.setProperty(prop, value, 'important')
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

      const openChangelog = () => {
        try {
          const url = dshReleaseNotesUrl()
          const link = document.createElement('a')
          link.href = url
          link.target = '_blank'
          link.rel = 'noreferrer'
          link.style.display = 'none'
          document.body.append(link)
          link.click()
          link.remove()
        } catch (error) {
          console.error('[dsh-sundry] open DSH release notes failed:', error)
        }
      }

      const getMenuItems = () => [
        { id: 'reload', label: translate('quickRefresh'), action: refresh },
        { id: 'restart', label: translate('quickRestart'), action: () => void restart() },
        { id: 'changelog', label: translate('quickChangelog'), action: openChangelog },
      ]

      const openMenu = (button) => {
        if (active !== null && active.button === button) {
          closeMenu(true)
          return
        }
        closeMenu()
        ensureStyles()
        const popover = document.createElement('div')
        popover.id = 'dsh-sundry-desktop-menu-popover'
        popover.className = 'dsh-sundry-desktop-menu-popover'
        popover.dataset.plugin = 'dsh-sundry'
        popover.setAttribute('role', 'menu')
        popover.tabIndex = -1
        // Theme plugins may try to restyle role=menu popovers asynchronously.
        // Inline-important declarations keep the native flat look regardless.
        let dark = false
        try { dark = window.matchMedia('(prefers-color-scheme: dark)').matches } catch (error) { dark = false }
        forceImportant(popover, {
          width: 'max-content', 'min-width': 'min(110px, 100vw - 24px)', 'max-width': 'min(360px, 100vw - 24px)',
          padding: '10px 0', margin: '0', display: 'flex', 'flex-direction': 'column', gap: '0',
          'box-sizing': 'border-box', border: '0', 'border-radius': '8px', outline: 'none',
          background: dark ? '#1f1f1f' : '#f9f9f9',
          'box-shadow': dark ? '0 2px 8px rgba(0, 0, 0, 0.4)' : '0 2px 8px rgba(0, 0, 0, 0.18)',
          color: dark ? '#ffffff' : '#1a1a1a',
          'font-family': '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", system-ui, sans-serif',
          'font-size': '12px', 'font-weight': '400', 'line-height': '17px', 'letter-spacing': 'normal',
          'text-shadow': 'none', 'text-transform': 'none', 'overflow': 'visible', 'transform': 'none',
        })
        const items = getMenuItems()
        for (const item of items) {
          const entry = document.createElement('button')
          entry.type = 'button'
          entry.setAttribute('role', 'menuitem')
          entry.textContent = item.label
          forceImportant(entry, {
            display: 'flex', 'align-items': 'center', width: '100%', height: 'auto', 'min-height': '28px',
            padding: '4px 20px', margin: '0', 'text-align': 'left', border: '0', 'border-radius': '0',
            color: 'inherit', 'font-family': 'inherit', 'font-size': '12px', 'font-weight': '400', 'line-height': '17px',
            'letter-spacing': 'normal', 'text-shadow': 'none', 'box-shadow': 'none', transform: 'none',
            cursor: 'default', outline: 'none', 'white-space': 'nowrap', 'box-sizing': 'border-box',
            background: 'transparent',
          })
          // Skin plugins react to nodes appended on document.body (Claude Style's composer
          // observer re-themes role=menu popovers). Mount the menu under <html> instead of
          // <body> so that observer never sees it, and drive the hover/focus highlight inline.
          const setHover = (on) => {
            forceImportant(entry, { background: on ? (dark ? '#363635' : '#e5e5e5') : 'transparent' })
          }
          entry.addEventListener('pointerenter', () => setHover(true))
          entry.addEventListener('pointerleave', () => setHover(false))
          entry.addEventListener('focus', () => setHover(true))
          entry.addEventListener('blur', () => setHover(false))
          entry.addEventListener('click', (event) => {
            event.preventDefault()
            event.stopPropagation()
            closeMenu()
            setTimeout(() => { void Promise.resolve(item.action()).catch(() => {}) }, 10)
          })
          popover.append(entry)
        }
        const container = document.documentElement ?? document.body
        container.append(popover)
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
            const focused = popover.querySelector('button[role="menuitem"]:focus')
            const index = entries.indexOf(focused)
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

      const scheduleMount = () => {
        if (stopped || !enabled || mountQueued) return
        mountQueued = true
        queueMicrotask(() => {
          mountQueued = false
          if (!stopped && enabled) mountMenu()
        })
      }
      const startObserver = () => {
        if (hostObserver !== null || typeof document === 'undefined') return
        hostObserver = new MutationObserver(scheduleMount)
        hostObserver.observe(document.body, { childList: true })
      }
      const stopObserver = () => {
        if (hostObserver === null) return
        hostObserver.disconnect()
        hostObserver = null
      }

      const apply = () => {
        const next = getEnabled()
        enabled = next
        if (!next) {
          stopObserver()
          unmountMenu()
          closeToast()
          return
        }
        startObserver()
        mountMenu()
      }

      if (enabled) {
        startObserver()
        mountMenu()
      }
      if (typeof document !== 'undefined') {
        const onFullscreen = () => { if (document.documentElement.hasAttribute('data-fullscreen')) closeMenu() }
        const fullscreenObserver = new MutationObserver(onFullscreen)
        fullscreenObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-fullscreen'] })
        cleanup.push(() => fullscreenObserver.disconnect())
      }
      cleanup.push(subscribe(apply))
      cleanup.push(stopObserver)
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
