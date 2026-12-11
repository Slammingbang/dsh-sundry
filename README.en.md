# Sundry plugins · dsh-sundry

English ｜ [简体中文](README.md)

> Small everyday DSH tweaks collected in one bundle; ships the built-in terminal tab keepalive.

## Why another one

On DSH 0.2.2-rc.5 the right sidebar's built-in terminal registers its tab type without `keepMounted`. The sidebar keeps a tab body only while `keepMounted === true`, so switching sessions or sidebar tabs unmounts the terminal; coming back remounts xterm and replays the whole screen snapshot, about 1.4 s of freeze each time. This plugin sets the flag, matching what DSH's own browser tab does.

## Features

- Terminal keepalive: sets `keepMounted` to `true` on the `terminal` tab type, so switching sessions or sidebar tabs no longer tears down xterm or replays the snapshot.
- Registration-order fallback: the built-in type may register after this plugin, so the feature patches once immediately and then follows the registry.
- It only flips that one flag. Terminal content and host data are untouched.

## Install

Requires DSH 0.2.2 or later; refresh the page after installing.

**npm package name** (published to npm, no Git needed)

```
dsh-sundry
```

**With Git installed**

```
https://github.com/Slammingbang/dsh-sundry
```

The installer treats this as a git dependency and resolves it with `git ls-remote`.

**Local directory** (development, no network needed)

```
D:\项目\dsh工具\dsh-sundry
```

### Install errors

| Error | Real cause | Fix |
| --- | --- | --- |
| `'git' is not recognized` / `ERR_PNPM_GIT_RESOLVE_FAILED` | Repository URL used, but Git is not installed | Install Git, or use a local path |
| `ECONNRESET` / cannot reach github.com | Network route to GitHub blocked | Use the local path, or put an acceleration prefix in front of the URL |

## How it works

The client plugin reads `ctx.sidebarRightTabs` inside `apply` and sets `keepMounted = true` on the `terminal` definition. Because the built-in type can register later, it patches once immediately and subscribes to the registry so the flag lands as soon as the type appears; `ctx.effect` unsubscribes on unload. Each feature has its own `try/catch`, so one failure never keeps the others from working.

## Limitations (intentional)

- Only the right sidebar's built-in terminal tab; third-party terminal plugins are unaffected.
- Every opened terminal tab stays in memory (xterm plus its output stream).
- If a future built-in type already sets `keepMounted`, this feature becomes a no-op and logs one info line.
- Depends on the `sidebarRightTabs` service; without it this feature stays inactive and the rest of the plugin is unaffected.
- The first open of a terminal still replays one snapshot.

## File layout

```
dsh-sundry/
  client.js          Client half: the features list, currently terminal-keepalive
  index.js           Host half: empty apply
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