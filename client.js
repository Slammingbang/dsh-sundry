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

    /** Everything this plugin adds. New features go here, nowhere else. */
    const features = []

    return {
      inject: ['locale'],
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

