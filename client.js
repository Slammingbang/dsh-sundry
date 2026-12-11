/**
 * dsh-sundry — client half.
 *
 * One bundle, many small features. A feature is a `{ id, install }` entry in
 * `features`; `install(ctx, t)` runs inside `apply` and returns a dispose
 * function. Features never share state, so one that fails (or a host that lost
 * an extension point) cannot keep the others from mounting.
 *
 * @module dsh-sundry/client
 */
window.__ModuleLoader__.load({
  id: 'dsh-sundry',
  factory(require) {
    const NS = 'dshPersonal'
    const dictionaries = {
      zh: {
        pluginName: '个人插件',
      },
      en: {
        pluginName: 'Personal plugins',
      },
    }

    /**
     * Put `keepMounted` on the built-in terminal tab.
     *
     * The sidebar unmounts a tab body unless its type sets `keepMounted`, so
     * switching tabs or sessions tears down xterm, remounts it and replays the
     * whole screen snapshot (about 1.4 s of freeze on DSH 0.2.2-rc.5). The
     * built-in terminal type registers without the flag; this feature sets it
     * as soon as the type appears and keeps it set across re-registrations.
     */
    const terminalKeepalive = {
      id: 'terminal-keepalive',
      install(ctx) {
        const KIND = 'terminal'
        const log = (message) => console.info(`[dsh-sundry] terminal keepalive: ${message}`)
        let patched = false
        const fix = () => {
          try {
            const registry = ctx.sidebarRightTabs
            const definition = registry === undefined ? undefined : registry.get(KIND)
            if (definition === undefined) return
            if (definition.keepMounted === true) {
              if (!patched) {
                patched = true
                log('built-in terminal tab already keepMounted')
              }
              return
            }
            definition.keepMounted = true
            patched = true
            log('built-in terminal tab keepMounted -> true')
          } catch (error) {
            console.error('[dsh-sundry] terminal keepalive failed:', error)
          }
        }
        // The built-in terminal type may register after this plugin applies:
        // try once now, then follow the registry until the type shows up.
        fix()
        const registry = ctx.sidebarRightTabs
        const subscribe = registry === undefined ? undefined : registry.subscribe
        if (typeof subscribe !== 'function') return () => {}
        const off = subscribe.call(registry, fix)
        return () => off()
      },
    }

    /** Everything this plugin adds. New features go here, nowhere else. */
    const features = [terminalKeepalive]

    return {
      inject: ['locale', 'sidebarRightTabs'],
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
      },
    }
  },
})

