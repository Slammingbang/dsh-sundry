# Sundry plugins · dsh-sundry

English ｜ [简体中文](README.md)

> Small everyday DSH tweaks; currently ships an experimental built-in terminal keepalive and a Tools menu (Reload DSH / Restart DSH) in the Windows desktop title bar.

## Features

### Built-in terminal keepalive (experimental)

Sets `keepMounted` on the built-in `terminal` tab type so switching sessions or sidebar tabs no longer unmounts the terminal body and replays the whole screen snapshot.

**Tradeoff**: DSH 0.3.0 already keeps the terminal process and view alive on its own; forcing the body to stay mounted means hidden xterm instances keep receiving and writing output. With many terminals open or large command output this can stutter; turn off the Built-in terminal keepalive switch in Settings → Sundry plugins to disable it (or turn off `dsh-sundry` in the Plugins page). The switch state lives in page localStorage.

### Desktop quick actions (Windows desktop app)

Appends a Tools menu after the native 应用 and 编辑 buttons in the Windows desktop title bar:

- **Reload DSH**: reloads only the current page (`location.reload()`); the Host and app keep running.
- **Restart DSH**: ends and reopens the entire DeepSeek Harness app. Running tasks are interrupted; a confirmation prompt appears first.

Restart goes through this plugin's Host route: `GET /api/dsh-sundry/desktop?action=status` returns a token generated for this Host boot, and `POST ...?action=restart` must carry it in `x-dsh-sundry-restart-key`. The Host starts a detached helper, waits for the old Electron main process to exit, then launches the same executable. The helper runs in the app's bundled Electron Node mode and needs no system Node. Non-desktop hosts such as plain `dsh web` refuse to restart. The approach follows the desktop-menu implementation of [dsh-codex-ui](https://github.com/MichengAI/dsh-codex-ui).

Enabled by default; turn it off in Settings → Sundry plugins to remove the Tools button.

## Install

Requires DSH 0.3.0 or later; refresh the page after installing.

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

Open Settings → Sundry plugins to see the collection overview: version and the feature list (built-in terminal keepalive and desktop quick actions). Each feature has its own row with a switch to turn it on or off.

## How it works

The built-in terminal tab type registers without `keepMounted`. The sidebar keeps a tab body only while `keepMounted === true`; otherwise switching away unmounts xterm, and switching back runs `reset + full-screen write(snapshot)`, about 1.4 s of freeze on 0.2.x. This feature sets the field to `true` at client startup and follows the registry to cover registration order.

Desktop quick actions need no official extension point: Electron's preload renders 应用 and 编辑 inside the open shadow root of `[data-windows-menu]`, and the client watches that host, appending a Tools button to the end of its menubar. The two official buttons and their native menus stay untouched.

## File layout

```
dsh-sundry/
  client.js          Client half: feature list; currently terminal-keepalive and desktop-quick-actions
  index.js           Host half: registers /api/dsh-sundry/desktop
  restart.js         Desktop restart detection, token check, detached helper
  cordis.patch.yml   Bundle patch
  locale/zh.json
  locale/en.json
  icon.svg
  assets/icon-180.png assets/icon-512.png
```

## Development

```bash
node --check client.js
npm pack --dry-run
```

The browser console should log:

```
[dsh-sundry] terminal keepalive: built-in terminal tab keepMounted -> true
```

## License

MIT
