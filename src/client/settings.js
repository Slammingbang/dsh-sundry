// Settings → 小插件合集 panel and its toggles.
import React from 'react'
import { dictionaries } from './locales.js'
import { MarketUpdater } from './market-updater.js'

const h = React.createElement
const REPO_URL = 'https://github.com/Slammingbang/dsh-sundry'
const ISSUES_URL = 'https://github.com/Slammingbang/dsh-sundry/issues'
const STYLE_ID = 'dsh-sundry-ui-style'

export function createSettings({ features, states, version }) {

    if (typeof document !== 'undefined' && document.getElementById?.(STYLE_ID) == null && document.head) {
      const styleEl = document.createElement('style')
      styleEl.id = STYLE_ID
      // Tag the sheet as ours so skin plugins (e.g. dsh-claude-style) do not treat it as a foreign sheet.
      styleEl.dataset.plugin = 'dsh-sundry'
      styleEl.textContent = [
        '.dsu-pill{ text-decoration:none; }',
        '.dsu-pill:hover{ background:rgba(128,128,128,0.22) !important; border-color:rgba(128,128,128,0.45) !important; }',
        '.dsu-pill:focus-visible{ outline:2px solid #4d6bfe; outline-offset:2px; }',
      ].join('\n')
      document.head.appendChild(styleEl)
    }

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
      headerRight: { marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px' },
      // Same outline pill as dsh-lazy-mount's header links.
      pill: {
        display: 'inline-flex', alignItems: 'center', gap: '6px',
        padding: '5px 10px', borderRadius: '8px',
        border: '1px solid rgba(128,128,128,0.32)', background: 'rgba(128,128,128,0.12)',
        color: 'inherit', fontFamily: 'inherit', fontSize: '12px', fontWeight: 500,
        lineHeight: 1, whiteSpace: 'nowrap', cursor: 'pointer',
      },
      pillIcon: { width: '14px', height: '14px', display: 'block', flexShrink: 0 },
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
      subList: { display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' },
      subRow: { display: 'flex', alignItems: 'center', gap: '8px' },
      subLabel: { fontSize: '11.5px', color: 'var(--dsw-alias-label-secondary)', minWidth: '72px' },
      subSwitch: {
        width: 30, height: 18, borderRadius: 9, border: 'none', padding: 0,
        position: 'relative', cursor: 'pointer', flexShrink: 0, transition: 'background 0.18s, opacity 0.18s',
      },
      subKnob: {
        position: 'absolute', top: 2, left: 0, width: 14, height: 14, borderRadius: 7,
        background: '#fff', transition: 'transform 0.18s', display: 'block',
      },
      thresholdRow: { display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px', flexWrap: 'wrap' },
      thresholdLabel: { fontSize: '11.5px', color: 'var(--dsw-alias-label-secondary)', whiteSpace: 'nowrap' },
      thresholdInput: {
        width: 96, boxSizing: 'border-box', padding: '4px 8px', font: 'inherit', fontSize: '12px',
        border: '1px solid rgba(128,128,128,0.35)', borderRadius: '7px',
        background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-primary)', outline: 'none',
      },
      thresholdHint: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)' },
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
      // Tabs styled like dsh-lazy-mount's settings page.
      tabs: {
        display: 'flex', gap: '4px',
        borderBottom: '1px solid rgba(128,128,128,0.2)', paddingBottom: 0,
      },
      tab: {
        fontSize: '12px', padding: '7px 12px', border: 'none', borderBottom: '2px solid transparent',
        background: 'transparent', color: 'inherit', cursor: 'pointer', opacity: 0.6,
      },
      tabActive: {
        fontSize: '12px', padding: '7px 12px', border: 'none', borderBottom: '2px solid #4d6bfe',
        background: 'transparent', color: 'inherit', cursor: 'pointer', opacity: 1, fontWeight: 500,
      },
      tabPanel: { display: 'flex', flexDirection: 'column', minWidth: 0 },
    }

    function GitHubIcon() {
      return h('svg', {
        viewBox: '0 0 16 16', 'aria-hidden': true, focusable: false,
        style: S.pillIcon, fill: 'currentColor',
      }, h('path', {
        d: 'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.03 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.012 8.012 0 0 0 16 8c0-4.42-3.58-8-8-8Z',
      }))
    }

    function FeedbackIcon() {
      return h('svg', {
        viewBox: '0 0 16 16', 'aria-hidden': true, focusable: false,
        style: S.pillIcon, fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
      }, [
        h('path', { key: 'bubble', d: 'M13.6 9.1a1.6 1.6 0 0 1-1.6 1.6H6.2L3.2 13v-2.3h-.4a1.6 1.6 0 0 1-1.6-1.6V4a1.6 1.6 0 0 1 1.6-1.6h9.2A1.6 1.6 0 0 1 13.6 4z' }),
        h('path', { key: 'line', d: 'M4.6 6.4h6.8' }),
      ])
    }

    function FeatureRow({ t, feature, enabled, onToggle, subSwitches, extra }) {
      const titleKey = enabled
        ? (feature.toggleTitleKeys?.[0] ?? 'toggleOnTitle')
        : (feature.toggleTitleKeys?.[1] ?? 'toggleOffTitle')
      return h('div', { style: S.row }, [
        h('div', { key: 'main', style: S.rowMain }, [
          h('span', { key: 'name', style: S.rowName }, t(feature.titleKey)),
          h('span', { key: 'note', style: S.rowNote }, t(feature.noteKey)),
          extra ?? null,
          subSwitches?.length
            ? h('div', { key: 'subs', style: S.subList }, subSwitches.map((sub) => h('div', {
                key: sub.id, style: S.subRow,
              }, [
                h('span', { key: 'label', style: S.subLabel }, t(sub.labelKey)),
                h('button', {
                  key: 'switch',
                  type: 'button',
                  role: 'switch',
                  'aria-checked': sub.enabled,
                  'aria-label': t(sub.labelKey),
                  disabled: !enabled,
                  onClick: sub.onToggle,
                  style: {
                    ...S.subSwitch,
                    background: sub.enabled ? '#4d6bfe' : 'rgba(128,128,128,0.35)',
                    opacity: enabled ? 1 : 0.45,
                  },
                }, h('span', {
                  style: { ...S.subKnob, transform: sub.enabled ? 'translateX(14px)' : 'translateX(2px)' },
                })),
              ])))
            : null,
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
      const [githubOverview, setGithubOverview] = React.useState(() => states.githubOverview.enabled())
      const [githubLeft, setGithubLeft] = React.useState(() => states.githubLeft.enabled())
      const [githubRight, setGithubRight] = React.useState(() => states.githubRight.enabled())
      const [pasteFold, setPasteFold] = React.useState(() => states.pasteFold.enabled())
      const [pasteThreshold, setPasteThreshold] = React.useState(() => states.pasteFold.threshold())
      const [thresholdDraft, setThresholdDraft] = React.useState(() => String(states.pasteFold.threshold()))
      const [tab, setTab] = React.useState('features')
      React.useEffect(() => {
        const sync = () => {
          setKeepalive(states.keepalive.enabled())
          setQuickActions(states.quickActions.enabled())
          setAddToChat(states.addToChat.enabled())
          setBetterAdd(states.betterSidebar.enabled())
          setGithubOverview(states.githubOverview.enabled())
          setGithubLeft(states.githubLeft.enabled())
          setGithubRight(states.githubRight.enabled())
          setPasteFold(states.pasteFold.enabled())
          setPasteThreshold(states.pasteFold.threshold())
          setThresholdDraft(String(states.pasteFold.threshold()))
        }
        const subscriptions = new Set([
          states.keepalive.subscribe,
          states.quickActions.subscribe,
          states.addToChat.subscribe,
          states.betterSidebar.subscribe,
          states.githubOverview.subscribe,
          states.pasteFold.subscribe,
        ])
        const unsubscribes = [...subscriptions].map((subscribe) => subscribe(sync))
        return () => { for (const off of unsubscribes) off() }
      }, [])
      const switchOf = (feature) => {
        if (feature.id === 'desktop-quick-actions') return [quickActions, states.quickActions.setEnabled]
        if (feature.id === 'add-to-chat') return [addToChat, states.addToChat.setEnabled]
        if (feature.id === 'better-sidebar-add-to-chat') return [betterAdd, states.betterSidebar.setEnabled]
        if (feature.id === 'github-overview') return [githubOverview, states.githubOverview.setEnabled]
        if (feature.id === 'paste-fold') return [pasteFold, states.pasteFold.setEnabled]
        return [keepalive, states.keepalive.setEnabled]
      }
      const isEnabled = (feature) => Boolean(switchOf(feature)[0])
      const toggle = (feature) => {
        const [value, set] = switchOf(feature)
        set(!value)
      }
      const githubSubSwitches = [
        { id: 'left', labelKey: 'githubOverviewLeftShort', enabled: githubLeft, onToggle: () => states.githubLeft.setEnabled(!githubLeft) },
        { id: 'right', labelKey: 'githubOverviewRightShort', enabled: githubRight, onToggle: () => states.githubRight.setEnabled(!githubRight) },
      ]
      const commitThreshold = (raw) => {
        if (typeof raw === 'string' && raw.trim() === '') { setThresholdDraft(String(pasteThreshold)); return }
        const parsed = Number(raw)
        if (!Number.isFinite(parsed)) { setThresholdDraft(String(pasteThreshold)); return }
        states.pasteFold.setThreshold(parsed)
        setPasteThreshold(states.pasteFold.threshold())
        setThresholdDraft(String(states.pasteFold.threshold()))
      }
      const pasteFoldExtra = h('div', { key: 'threshold', style: S.thresholdRow }, [
        h('label', { key: 'label', style: S.thresholdLabel, htmlFor: 'dsu-paste-fold-threshold' }, t('pasteFoldThresholdLabel')),
        h('input', {
          key: 'input', id: 'dsu-paste-fold-threshold', type: 'number', min: 100, max: 1000000, step: 100,
          value: thresholdDraft, disabled: !pasteFold,
          style: { ...S.thresholdInput, opacity: pasteFold ? 1 : 0.5 },
          onChange: (event) => setThresholdDraft(event.target.value),
          onBlur: (event) => commitThreshold(event.target.value),
          onKeyDown: (event) => { if (event.key === 'Enter') commitThreshold(event.target.value) },
        }),
        h('span', { key: 'unit', style: S.thresholdHint }, t('pasteFoldThresholdUnit')),
      ])
      return h('div', { style: S.root }, [
        h('div', { key: 'head', style: S.head }, [
          h('h2', { key: 'title', style: S.title }, t('pluginName')),
          h('span', { key: 'version', style: S.version }, `${t('version')} ${version}`),
          h('span', { key: 'links', style: S.headerRight }, [
            h('a', {
              key: 'github', className: 'dsu-pill', style: S.pill,
              href: REPO_URL, target: '_blank', rel: 'noreferrer', title: t('githubTitle'),
            }, [h(GitHubIcon, { key: 'icon' }), 'GitHub']),
            h('a', {
              key: 'feedback', className: 'dsu-pill', style: S.pill,
              href: ISSUES_URL, target: '_blank', rel: 'noreferrer', title: t('feedbackTitle'),
            }, [h(FeedbackIcon, { key: 'icon' }), t('feedbackLabel')]),
          ]),
        ]),
        h('div', { key: 'tabs', style: S.tabs, role: 'tablist' }, [
          h('button', {
            key: 'features-tab', type: 'button', role: 'tab', 'aria-selected': tab === 'features',
            style: tab === 'features' ? S.tabActive : S.tab,
            onClick: () => setTab('features'),
          }, `${t('features')} (${features.length})`),
          h('button', {
            key: 'updates-tab', type: 'button', role: 'tab', 'aria-selected': tab === 'updates',
            style: tab === 'updates' ? S.tabActive : S.tab,
            onClick: () => setTab('updates'),
          }, t('tabUpdates')),
        ]),
        tab === 'features'
          ? h('div', { key: 'features', style: { ...S.section, ...S.tabPanel }, role: 'tabpanel' }, [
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
                    subSwitches: feature.id === 'github-overview' ? githubSubSwitches : undefined,
                    extra: feature.id === 'paste-fold' ? pasteFoldExtra : undefined,
                  }))),
            ])
          : null,
        // Always mounted: opening this plugin's settings page starts the update check,
        // even while the 功能 tab is shown; switching tabs keeps the result.
        h('div', {
          key: 'updates', style: { ...S.tabPanel, display: tab === 'updates' ? 'flex' : 'none' },
          role: 'tabpanel', 'aria-hidden': tab !== 'updates',
        }, [
          h(MarketUpdater, { key: 'market-updater', t }),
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
