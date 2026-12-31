# Sundry plugins · dsh-sundry

English ｜ [简体中文](README.md)

> Small everyday DSH tweaks in one bundle: an experimental built-in terminal keepalive, a Tools menu in the Windows desktop title bar, "Add to chat (@ reference)" file/folder context actions (native file tabs + dsh-better-sidebar), a cross-repository GitHub overview, long-paste folding in the composer, and plugin updates in Settings (npm / GitHub first, dshmarket fallback).

## Screenshots

**Settings · Features**

![Sundry plugins · Features](assets/preview-features.png)

**Settings · Updates**

![Sundry plugins · Plugin updates](assets/preview-updates.png)

**Desktop title bar · Tools menu**

![Desktop title bar Tools menu](assets/preview-tools-menu.png)

## Features

### Built-in terminal keepalive (experimental)

Sets `keepMounted` on the built-in `terminal` tab type so switching sessions or sidebar tabs no longer unmounts the terminal body and replays the whole screen snapshot.

**Off by default**; turn it on in Settings → Sundry plugins.

**Tradeoff**: DSH 0.3.0 already keeps the terminal process and view alive on its own; forcing the body to stay mounted means hidden xterm instances keep receiving and writing output. With many terminals open or large command output this can stutter; turn off the Built-in terminal keepalive switch in Settings → Sundry plugins to disable it (or turn off `dsh-sundry` in the Plugins page). The switch state lives in page localStorage.

### Desktop quick actions (Windows desktop app)

Appends a Tools menu after the native 应用 and 编辑 buttons in the Windows desktop title bar:

- **Reload DSH**: reloads only the current page (`location.reload()`); the Host and app keep running.
- **Restart DSH**: ends and reopens the entire DeepSeek Harness app. Running tasks are interrupted; a confirmation prompt appears first.
- **What's new**: opens the GitHub release notes for the running DSH version in a new browser tab (`dsh-v<version>`, version read from `window.__DSH_BOOT__.release.version`; falls back to the releases list when unknown).

Restart goes through this plugin's Host route: `GET /api/dsh-sundry/desktop?action=status` returns a token generated for this Host boot, and `POST ...?action=restart` must carry it in `x-dsh-sundry-restart-key`. The Host starts a detached helper, waits for the old Electron main process to exit, then launches the same executable. The helper runs in the app's bundled Electron Node mode and needs no system Node. Non-desktop hosts such as plain `dsh web` refuse to restart. The approach follows the desktop-menu implementation of [dsh-codex-ui](https://github.com/MichengAI/dsh-codex-ui).

Enabled by default; turn it off in Settings → Sundry plugins to remove the Tools button.

### Add to chat (@ reference) in context menus

Both entry points insert the file or folder as a real `@` reference into the draft of the Session that owns it: existing text is kept, nothing is sent, and focus returns to the composer. They are disabled while the draft cannot take references.

- **Native file tab**: the right-sidebar file tab context menu has an "Add to chat" row at the bottom (default on, own switch; a file tab itself only ever shows files).
- **dsh-better-sidebar**: contributes an "Add to chat (@ reference)" row to its file tree menu through its public `registerFileAction` API, available for both files and folders, with its own switch; it is registered only when dsh-better-sidebar is installed. better-sidebar's own plain-text "Add to chat" stays untouched.

### GitHub overview

Adds a GitHub entry with an unread badge to the left sidebar and a GitHub overview tab to the right sidebar; either opens one cross-repository list of pending items:

- **Sources**: issues assigned to me, PRs awaiting my review, issues/PRs created by me, replies to me, unread mentions, issues/PRs I am involved in, new issues in repositories I own, and closed/merged issues/PRs I am involved in (Completed). Rows group by repository, the same issue/PR appears once, and reasons merge.
- **Category filter**: a row of chips above the list — All / Review / Assigned / Created / Replies / Mentions / Involved / New issues / Completed — narrows the list to one category. Completed items appear only under Completed and are excluded from All and the unread badge; that chip shows no count, and its items are a flat list sorted newest-first rather than grouped by repository. A secondary filter row under the chips narrows it by type (All / PR / Issue) and date (All / Last 7 days / Last 30 days / Last 90 days; Last 7 days is the default), with the current count on the right. Opening one still loads its body and comments so you can read the author's final reply. Both views render 40 rows at a time with a "Load more" button and use `content-visibility` per row so long lists stay responsive.
- **Unread badge**: unread GitHub notification threads plus issues created after the local last-seen mark. Read state lives only in local localStorage and never changes GitHub notifications; "Mark all read" clears the badge.
- **Details and handoff**: clicking a row loads its body and latest comments. The fixed bottom bar has "Back to list", "Hand to current chat", "New Session", "Open on GitHub", "Copy link" and "Ignore"; the body scrolls independently in the middle. Ignoring writes only local localStorage and can be restored from the Ignored category.
- **Low disturbance**: off by default. Settings → Sundry plugins → GitHub overview is one parent switch with left-sidebar and right-sidebar child switches; turning the parent on enables both children by default, and either side can be turned off independently. Data fetching starts only when an entry is on, once every 5 minutes plus an immediate refresh when the page opens, with at most one refresh in flight. It never opens a model turn, sends a message, or writes to GitHub.

Requires a locally installed and logged-in `gh` (scopes `repo`, `read:org`, `notifications` recommended); networking through `gh` depends on the GitHub accelerator. The Host route `GET /api/dsh-sundry/github-overview` is read-only and supports `action=list|detail|status`; it never returns tokens or raw `gh` output to the browser.

### Long-paste folding

Pasting a large block (by default **≥3000 bytes**, adjustable in Settings) into the composer folds it into one reference capsule so the draft stays responsive:

- **Capsule**: shows the text prefix and size, e.g. `Pasted「meeting notes: Wednesday…」· 1.2k chars`; one capsule per paste, several can coexist, and each expands in place on send.
- **Click the capsule**: opens a viewer/editor popup where you can edit the text and "Save changes", "Expand into composer" (writes the text back in place and removes the capsule), or "Delete" the whole block; click outside or press Esc to close.
- **Expand on send**: sending expands each capsule in place into its full (possibly edited) text.
- **Undo**: after "Expand into composer" or "Delete", pressing Alt+Z restores the capsule and it stays clickable, editable and expandable on send; the text of expanded/deleted capsules is kept for 15 minutes (up to 10 entries) for undo.
- **Restore after reload**: folded text lives in local browser storage (up to 20 entries / about 2M chars, oldest evicted first); if a reload leaves only the label text in the draft, the real text is written back into the composer instead of sending the label.
- **Theme-friendly**: capsules reuse DSH's native reference chip and the `conversation.input.reference.icon` slot; the popup only uses `--dsw-alias-*` theme variables and overrides no host class names, so it coexists with skin plugins such as dsh-claude-style.
- **Adjustable threshold**: change the fold threshold under Settings → Sundry plugins → Long-paste folding (100–1000000 bytes, 3000 by default); it is saved in localStorage and applies to new pastes immediately.
- **On by default**: turn off under Settings → Sundry plugins → Long-paste folding; disabling writes any still-folded text back into the composer so nothing is lost.

### Plugin updates

In Settings → Sundry plugins → **Updates** tab:

- **Automatic check**: opening the Sundry plugins settings page starts the update check (even while the Features tab is showing; results are kept when switching tabs), and reopening it within five minutes reuses the last result; the "Check for updates" button still forces a fresh check.
- **Source priority**: checks and updates through **npm / GitHub** first, using DSH's own `PluginManager.updateBundle` (npm packages from the configured registry; GitHub-installed updatable packages via a new pinned commit). `dshmarket`'s public update API v1 is used only when both npm and GitHub are unreachable (or the Host route is unavailable); the panel shows the current source or that it fell back to dshmarket.
- **Aligned official prereleases update normally**: a prerelease of an `@deepseek-ai/dsh*` package that exactly matches the running DSH version (e.g. DSH 0.4.1-alpha.1 with sidechat 0.4.1-alpha.1) is offered as a normal update marked "matches the running DSH version; can update directly"; other prereleases stay a hint and never cross version lines. When the installed version is already incompatible and `PluginManager.updateBundle` refuses to replace it, the updater first validates the target manifest against the running DSH, then installs it directly in the profile with DSH's bundled pnpm running `pnpm add <package>@<version> --save-exact` (so a different pnpm on PATH cannot rewrite node_modules); a DSH restart is required afterwards.
- **Every installed plugin is listed**: icon, title, description, `package · vcurrent`; updatable rows show `→ vnew`, up-to-date rows say "up to date", official/built-in/local (link/file) plugins show why they cannot be auto-updated, failed checks show the error, and disabled plugins are marked.
- **Updating**: "Update all" sits beside "Check for updates" in the top-right corner. Updating stays disabled until the check finishes; afterwards "Update all (N)" or per-row "Update / Retry" are available. Progress is shown, and each row ends as updated or with a readable failure reason.
- **Background batch**: closing the settings panel does not stop an update; reopening the Updates tab reattaches to the running batch and shows live progress and the final result, without re-checking or starting a duplicate update.
- **Restart / refresh notice**: after updating, the panel says whether a page refresh or a DSH restart is needed; refresh offers a button, restart points to Tools → Restart DSH at the top or reopening the app.
- Official/built-in plugins are not offered as updates, so `not-removable` style errors do not appear.

### Header links

The settings header has two outline pill buttons (same style as dsh-lazy-mount): **GitHub** opens this repository and **Feedback** opens its issues. DSH release notes live in the desktop Tools menu.

## Install

Requires DSH 0.3.0 or later. Refresh the page after installing; restart DSH if the Host half changed.

**npm package name** (no Git needed)

```
dsh-sundry
```

**With Git installed**

```
https://github.com/Slammingbang/dsh-sundry
```

**Local directory** (development, no network needed)

```
D:\项目\dsh工具\dsh-sundry
```

## Overview in Settings

Open Settings → Sundry plugins: the header shows the name, version and GitHub / Feedback links; below it are two tabs:

- **`Features (6)`**: Built-in terminal keepalive, Desktop quick actions, Add to chat on native tabs, better-sidebar Add to chat (@ reference), GitHub overview (the parent switch with left-sidebar and right-sidebar child switches), and Long-paste folding; each has its own switch (state in localStorage).
- **`Updates`**: the plugin update list and controls described above, plus the DSH compatibility check at the top.

## How it works

- **Terminal keepalive**: the built-in terminal tab type registers without `keepMounted`; the sidebar keeps a body only while `keepMounted === true`. The client sets the field to `true` and follows the registry to cover registration order.
- **Desktop quick actions**: watches the open shadow root of `[data-windows-menu]` and appends a Tools button at the end of its menubar; the official buttons and native menus stay untouched.
- **Add to chat**: native tabs use the public `contextMenus.register({ target: 'tab' })` and insert through `ctx.conversation.input.for(binding.ctx).addReferences()`; better-sidebar uses its public `ctx.betterSidebar.registerFileAction()` and the same `addReferences`.
- **GitHub overview**: the Host half adds the read-only `GET /api/dsh-sundry/github-overview` route (`action=list|detail|status`, same-origin and authenticated). The list prefers one `gh api graphql` request containing six search groups (the author and involves issue/PR pairs are each one group); if it fails, it falls back to six `gh api` search queries plus `/notifications`, settles them with `Promise.allSettled` and dedupes by `<owner>/<repo>#<number>`; the queries cover assigned items, review requests, issues/PRs created by me, involves, new repository issues, and completed items via `is:closed involves:@me`. Details load the issue/PR and latest comments on demand, with the three requests issued in parallel; detail results are cached for two minutes and body/comment text is length-capped. The left-sidebar entry uses `sidebar.panellist`; the right-sidebar tab uses `ctx.sidebarRightTabs.register()` plus `sidebar.right.pane.tab`. The page itself still registers in the `main` key `dsh-sundry-github`; handoff uses `ctx.conversation.input.for(binding.ctx).setDraft()` and `ctx.uiWorkspace.startSession({ prompt })`, never sending automatically.
- **Long-paste folding**: capture-phase `paste` / `beforeinput` listeners record the text of each paste, and every session composer's draft store (`ctx.conversation.input.shell(sessionId)`) is watched for revision changes. When the pasted text reaches the threshold (3000 bytes by default, adjustable in Settings), the plugin registers the `dsh-sundry-paste` reference source through `inputTriggers.registerSource` and replaces just that run with a native reference chip in place; the text is held by ref in memory and localStorage. On submit the source's `codec.serialize(ref)` expands the current (possibly edited) text; clicking a chip calls `openReference` to open the popup. While the composer is busy (`submitting` / `adjudicating`) it refuses the chip, so folding retries every 200ms until it succeeds or times out after 5 minutes.
- **Plugin updates**: the Host half adds `GET /api/dsh-sundry/market-updates?action=check&lang=…` (read-only check), `POST ?action=update` (start one update, returns an operation id immediately) and `GET ?action=operation&id=…` (poll). All are same-origin authenticated Host routes. The check reads `PluginManager.listBundles()` for installed plugins, asks the configured npm registry (and fallbacks) for the compact `/-/package/<name>/dist-tags` endpoint first (falling back to the abbreviated packument), and reads the latest commit plus `package.json` for GitHub packages. Updates call `PluginManager.updateBundle()`; results are `applied` (page refresh needed) or `restart-required` (DSH restart needed). The client falls back to the dshmarket API v1 only when this direct path is unavailable.

## File layout

```
dsh-sundry/
  client.js                  Build output (generated by scripts/build-client.mjs; do not edit)
  index.js                   Host half: desktop restart + plugin update + GitHub overview routes
  restart.js                 Desktop restart detection, token check, detached helper
  market-host.js             Host half: npm/GitHub checks, PluginManager updates
  github-overview-host.js    Host half: read-only gh queries, merge and details
  src/client/
    plugin.js                State, feature objects, inject/apply entry
    locales.js               zh/en copy and version
    settings.js              Settings tabs, feature switches, header links
    market-updater.js        Update list and controls UI
    market-logic.js          Update logic: direct/fallback, API calls, pure helpers
    github-overview.js       Overview page, left/right sidebar entries, details and handoff
    github-overview-logic.js Grouping, ordering, unread and summary helpers
    github-overview-api.js   Fetch wrapper for the overview Host route
    desktop-menu.js          Windows title-bar Tools menu
    file-reference.js        @-reference helpers
    add-to-chat-menu.js      Native file tab menu "Add to chat"
    better-sidebar-action.js better-sidebar file menu "Add to chat (@ reference)"
    paste-fold.js            Long-paste folding: paste listeners, chip insertion, viewer/editor popup, send expansion
  scripts/build-client.mjs   esbuild bundle script
  cordis.patch.yml           Bundle patch
  locale/zh.json
  locale/en.json
  icon.svg
  assets/*.png
  README.md README.en.md CHANGELOG.md LICENSE
```

## Development

```bash
pnpm install
pnpm build          # same as npm run build; regenerates client.js
node --check client.js
node --check market-host.js
npm pack --dry-run
```

- Edit `src/client/**`, then run `pnpm build`; do not edit `client.js` by hand.
- Client-only changes appear after a page refresh; Host changes (`index.js` / `restart.js` / `market-host.js`) need a DSH restart.
- The browser console should log:

```
[dsh-sundry] terminal keepalive: built-in terminal tab keepMounted -> true
```

## License

MIT
