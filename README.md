# 小插件合集 · dsh-sundry

[English](README.en.md) ｜ 简体中文

> 日常 DSH 小改动的合集：实验性内置终端保活、Windows 桌面端顶部「工具」菜单、文件右键「添加到对话（@引用）」（原生标签页 + dsh-better-sidebar）、以及设置页里的插件更新（npm / GitHub 优先，dshmarket 回退）。

## 界面预览

**设置页 · 功能**

![小插件合集 · 功能页](assets/preview-features.png)

**设置页 · 插件更新**

![小插件合集 · 插件更新页](assets/preview-updates.png)

**桌面顶栏 · 工具菜单**

![桌面顶栏工具菜单](assets/preview-tools-menu.png)

## 功能

### 内置终端保活（实验）

给内置的 `terminal` tab 类型补 `keepMounted`，切换到别的会话或侧边栏 tab 时不再卸载终端正文、不再整屏重放快照。

**默认关闭**，在「设置 → 小插件合集」打开后生效。

**代价**：DSH 0.3.0 已自己保留终端进程和视图，强制常驻后隐藏的 xterm 仍会接收并写入输出。终端开得多或命令输出很大时可能反而卡顿；一旦卡顿，在设置 → 小插件合集里关掉「内置终端保活」的开关即可停用（也可在插件页关掉 `dsh-sundry`）。开关状态存于页面 localStorage。

### 桌面快捷操作（Windows 桌面端）

在 Windows 桌面端顶部原生菜单栏「应用」「编辑」后追加「工具」菜单：

- **刷新 DSH**：只重载当前页面（`location.reload()`），不重启 Host 或整个应用。
- **重启 DSH**：结束整个 DeepSeek Harness 应用并重新打开。运行中的任务会被中断，点击后先弹确认。
- **更新内容**：在浏览器新标签页打开当前运行 DSH 版本对应的 GitHub Release 说明（`dsh-v<version>`，版本从 `window.__DSH_BOOT__.release.version` 读取；读不到时回退到 releases 列表）。

重启走插件自己的 Host 路由：`GET /api/dsh-sundry/desktop?action=status` 返回本次启动随机生成的令牌，`POST ...?action=restart` 必须携带 `x-dsh-sundry-restart-key` 请求头。Host 会启动一个脱离进程的 helper，等旧 Electron 主进程退出后再拉起同一个 exe；helper 使用应用自带的 Electron Node 模式，不依赖系统 Node。纯 `dsh web` 等非桌面环境会拒绝重启。思路参考 [dsh-codex-ui](https://github.com/MichengAI/dsh-codex-ui) 的桌面菜单实现。

该功能默认开启，可在「设置 → 小插件合集」单独关闭；关闭后会移除顶部「工具」按钮，Host 路由仍可访问但状态接口会报告当前环境。

### 右键添加到对话（@引用）

两条入口都会把文件作为真正的 `@文件` 引用插入**该文件所属会话**的输入框：保留原草稿、不发送、焦点回到输入框；只对文件出现，草稿不可编辑时不可用。

- **原生文件标签页**：DSH 右侧栏打开的文件标签页右键菜单底部有「添加到对话」，默认开启，有自己的开关。
- **dsh-better-sidebar**：在它的文件树右键菜单贡献一条「添加到对话（@引用）」（`icon` 为 `@`，通过它的 `registerFileAction` 扩展点），独立开关；仅在安装了 dsh-better-sidebar 时注册。better-sidebar 自带的纯文本「添加到对话」保持不变。

### 插件更新

在「设置 → 小插件合集 → 插件更新」标签页：

- **自动检查**：打开「小插件合集」设置页即自动检查更新（即使停在「功能」标签页也在后台检查，切到「插件更新」时结果已保留）。
- **来源优先级**：优先用 **npm / GitHub** 检查更新，并调用 DSH 自带的 `PluginManager.updateBundle` 执行更新（npm 包从配置 registry 更新，GitHub 装的可更新包按新 commit 更新）。只有 npm 与 GitHub 都无法访问（或 Host 路由不可用）时，才回退到 `dshmarket` 的公开更新 API v1 检查并更新；面板会显示当前来源或「已回退到 dshmarket」。
- **列出所有已安装插件**：每行显示图标、名称、描述、`包名 · v当前版本`；可更新的显示 `→ v新版本`，已最新的标「已是最新」，官方/内置/本地（link/file）插件标不可自动更新原因，检查失败显示错误，已停用会标出。
- **更新操作**：右上角「一键更新全部」与「检查更新」并排。打开页面自动检查，**检查完成前一键更新全部和单行更新都不可用**；检查完成后可「一键更新全部（N）」或单行「更新 / 重试」。更新中显示进度，结束后每行显示已更新 / 失败原因。
- **生效提醒**：更新完成后若有插件需要刷新页面或重启 DSH 会明确提醒；需要刷新时提供「刷新页面」按钮，需要重启时提示用顶部「工具 → 重启 DSH」或重新打开应用。
- 官方/内置插件不会被当作可更新项，不会出现 `not-removable` 错误。

### 标题行入口

设置页标题行右侧有两个胶囊按钮（样式对齐 dsh-lazy-mount）：**GitHub** 打开本仓库；**问题反馈** 打开 issues。DSH 版本更新内容在桌面顶栏「工具」菜单里。

## 安装

需要 DSH 0.3.0 及以上；装完刷新页面，若更新了 Host 半需重启 DSH。

**npm 包名**（不需要 Git）

```
dsh-sundry
```

**需要本机装过 Git**

```
https://github.com/Slammingbang/dsh-sundry
```

**本地目录**（开发用，不需要网络）

```
D:\项目\dsh工具\dsh-sundry
```

## 设置里的概览

打开「设置 → 小插件合集」，标题行显示名称、版本与 GitHub / 问题反馈入口；下方是两个标签页：

- **`功能 (4)`**：内置终端保活、桌面快捷操作、右键添加到对话、better-sidebar 添加到对话（@引用），每个功能一行开关，逐项开启/关闭；状态存 localStorage。
- **`插件更新`**：插件更新列表与操作（见上）。

## 原理

- **内置终端保活**：内置终端 tab 类型注册时没有 `keepMounted`。侧边栏只保留 `keepMounted === true` 的正文；本功能在客户端启动时把该字段置为 `true`，并订阅注册表兜住注册顺序。
- **桌面快捷操作**：不依赖官方扩展点，监听 `[data-windows-menu]` 的 open shadow root 并向其 menubar 末尾追加「工具」按钮，官方两个按钮及其原生菜单保持不变。
- **右键添加到对话**：原生标签页用公开的 `contextMenus.register({ target: 'tab' })` 加菜单项，并通过 `ctx.conversation.input.for(binding.ctx).addReferences()` 插入引用；better-sidebar 用其公开的 `ctx.betterSidebar.registerFileAction()`，同样走 `addReferences`。
- **插件更新**：Host 半新增 `GET /api/dsh-sundry/market-updates?action=check&lang=…`（只读检查）、`POST ?action=update`（启动一次更新，立即返回 operationId）、`GET ?action=operation&id=…`（轮询结果），均为同源、需登录的 Host 路由。检查时读取 `PluginManager.listBundles()` 得到已安装插件，npm 来源请求配置 registry（及其 fallback）的 `dist-tags.latest`，GitHub 来源读取最新 commit 与 `package.json`；更新调用 `PluginManager.updateBundle()`，返回 `applied`（需刷新页面）或 `restart-required`（需重启）。客户端仅在这条直连路径不可用时回退到 dshmarket API v1。

## 文件结构

```
dsh-sundry/
  client.js                  构建产物（由 scripts/build-client.mjs 生成，勿手改）
  index.js                   Host 半：注册桌面重启路由与插件更新路由
  restart.js                 桌面重启探测、令牌校验与 detached helper
  market-host.js             Host 半：npm/GitHub 检查与 PluginManager 更新
  src/client/
    plugin.js                状态、features 对象、inject/apply 入口
    locales.js               中英文文案与版本号
    settings.js              设置页标签页、功能开关、标题行入口
    market-updater.js        插件更新列表与操作 UI
    market-logic.js          更新逻辑：直连/回退、API 调用、纯函数
    desktop-menu.js          Windows 顶栏「工具」菜单
    file-reference.js        @引用工具函数
    add-to-chat-menu.js      原生文件标签页右键「添加到对话」
    better-sidebar-action.js better-sidebar 文件右键「添加到对话（@引用）」
  scripts/build-client.mjs   esbuild 打包脚本
  cordis.patch.yml           bundle patch
  locale/zh.json
  locale/en.json
  icon.svg
  assets/*.png
  README.md README.en.md CHANGELOG.md LICENSE
```

## 开发

```bash
pnpm install
pnpm build          # 等价于 npm run build，重新生成 client.js
node --check client.js
node --check market-host.js
npm pack --dry-run
```

- 客户端源码在 `src/client/**`，改完运行 `pnpm build`；不要手改 `client.js`。
- 纯客户端改动刷新页面即可；改了 Host 半（`index.js` / `restart.js` / `market-host.js`）需重启 DSH。
- 装上后 Console 应出现：

```
[dsh-sundry] terminal keepalive: built-in terminal tab keepMounted -> true
```

## 许可证

MIT
