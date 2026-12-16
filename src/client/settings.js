// Settings → 小插件合集 panel and its toggles.
import React from 'react'
import { dictionaries } from './locales.js'

const h = React.createElement

export function createSettings({ features, states, version }) {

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
      const [keepalive, setKeepalive] = React.useState(() => states.keepalive.enabled())
      const [quickActions, setQuickActions] = React.useState(() => states.quickActions.enabled())
      const [addToChat, setAddToChat] = React.useState(() => states.addToChat.enabled())
      const [betterAdd, setBetterAdd] = React.useState(() => states.betterSidebar.enabled())
      React.useEffect(() => states.keepalive.subscribe(() => setKeepalive(states.keepalive.enabled())), [])
      React.useEffect(() => states.quickActions.subscribe(() => setQuickActions(states.quickActions.enabled())), [])
      React.useEffect(() => states.addToChat.subscribe(() => setAddToChat(states.addToChat.enabled())), [])
      React.useEffect(() => states.betterSidebar.subscribe(() => setBetterAdd(states.betterSidebar.enabled())), [])
      const switchOf = (feature) => {
        if (feature.id === 'desktop-quick-actions') return [quickActions, states.quickActions.setEnabled]
        if (feature.id === 'add-to-chat') return [addToChat, states.addToChat.setEnabled]
        if (feature.id === 'better-sidebar-add-to-chat') return [betterAdd, states.betterSidebar.setEnabled]
        return [keepalive, states.keepalive.setEnabled]
      }
      const isEnabled = (feature) => Boolean(switchOf(feature)[0])
      const toggle = (feature) => {
        const [value, set] = switchOf(feature)
        set(!value)
      }
      return h('div', { style: S.root }, [
        h('div', { key: 'head', style: S.head }, [
          h('h2', { key: 'title', style: S.title }, t('pluginName')),
          h('span', { key: 'version', style: S.version }, `${t('version')} ${version}`),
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

  return SundrySection
}
