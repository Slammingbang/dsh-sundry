# 小插件合集 · dsh-sundry

[English](README.en.md) ｜ 简体中文

> 日常 DSH 小改动的合集：实验性内置终端保活、Windows 桌面端顶部「工具」菜单、文件/文件夹右键「添加到对话（@引用）」（原生标签页 + dsh-better-sidebar）、跨仓库 GitHub 总览、输入框长文本粘贴折叠胶囊，以及设置页里的插件更新（npm / GitHub 优先，dshmarket 回退）。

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

两条入口都会把文件或文件夹作为真正的 `@引用` 插入**该项所属会话**的输入框：保留原草稿、不发送、焦点回到输入框；草稿不可编辑时不可用。

- **原生文件标签页**：DSH 右侧栏打开的文件标签页右键菜单底部有「添加到对话」，默认开启，有自己的开关（文件标签页本身只有文件）。
- **dsh-better-sidebar**：在它的文件树右键菜单贡献一条「添加到对话（@引用）」（`icon` 为 `@`，通过它的 `registerFileAction` 扩展点），文件和文件夹都可用，独立开关；仅在安装了 dsh-better-sidebar 时注册。better-sidebar 自带的纯文本「添加到对话」保持不变。

### GitHub 总览

在左侧栏加一个 GitHub 入口（带未读角标），右侧栏加一个 GitHub 总览 tab，点开是跨仓库的待处理事项总览：

- **汇总来源**：指派给我的 issue、请求我评审的 PR、我发出的 issue/PR、回复我的通知、提到我的通知、我参与过的 issue/PR、我拥有仓库里新开的 issue，以及我参与且已关闭/已合并的 issue/PR（已完成）；按仓库分组，同一 issue/PR 只出现一次，原因标签合并。
- **分类筛选**：页面上方有「全部 / 待评审 / 指派给我 / 我发出的 / 回复我的 / 提到我 / 我参与的 / 新 issue / 已完成」分类条，点击即可只看对应分类。已完成项只在「已完成」分类里展示，不计入「全部」和未读角标；该分类不显示数量，按更新时间倒序平铺（不按仓库分组），点开同样能看正文和评论，了解作者最后回复了什么。该分类下方还有二级筛选：类型（全部 / PR / Issue）和日期（全部 / 近 7 天 / 近 30 天 / 近 90 天，默认近 7 天），右侧显示当前条数。列表分批渲染（每次 40 条，底部「加载更多」），并对每行启用 `content-visibility`，条目多时也不容易卡。
- **未读角标**：GitHub notifications 中未读的线程，加上本机上次查看后新出现的 issue；已读状态只保存在本机 localStorage，不改 GitHub 通知状态，支持「全部已读」。
- **详情与交接**：点条目加载正文和最近评论；底部固定操作栏含「返回列表」「交给当前会话」「新建会话」「在 GitHub 打开」「复制链接」「忽略」，正文在中间区域独立滚动。忽略只写本机 localStorage，可从「已忽略」分类恢复。
- **低打扰**：默认关闭；「设置 → 小插件合集 → GitHub 总览」是一个父开关，下面是左侧栏 / 右侧栏两个子开关，父开关打开时默认两个子开关都开启，左右也可单独关闭。任一入口开启后才开始拉取数据，每 5 分钟一次，页面打开时立即刷新，同一时间只跑一个刷新。不会主动开模型回合、不自动发送、不写 GitHub。

依赖本机已安装并登录 `gh`（建议 scopes：`repo`、`read:org`、`notifications`）；`gh` 联网依赖 GitHub 加速器。Host 路由 `GET /api/dsh-sundry/github-overview` 只读，支持 `action=list|detail|status`，不向浏览器返回 token 或原始 `gh` 输出。

### 长文本粘贴折叠

在输入框粘贴大段文本（默认 **≥3000 字节**，阈值可在设置里改）时，自动折叠成一枚引用胶囊，草稿不再被长文本拖慢：

- **胶囊**：显示正文前缀与字数，例如 `粘贴「会议纪要：本周三…」· 1.2k 字`；每次粘贴一枚，多枚可共存，发送时按胶囊所在位置展开。
- **点击胶囊**：打开查看/编辑弹窗，可直接改正文并「保存修改」；也可以「展开到输入框」（把正文写回原位、胶囊移除）或「删除」整段；点外部或 Esc 关闭。
- **发送展开**：发送时按胶囊位置展开为（编辑后的）完整文本，编辑后的内容随消息发出。
- **撤销恢复**：点击「展开到输入框」或「删除」后按 Alt+Z 撤销，胶囊会恢复且仍可点击查看/编辑、发送时展开；展开/删除后的正文保留 15 分钟（最多 10 条）供撤销使用。
- **刷新恢复**：折叠内容保存在本机浏览器存储（最多 20 条 / 约 200 万字符，超出淘汰最旧）；刷新页面后若草稿里只剩标签文字，会自动把正文还原回输入框，不会把标签当正文发出去。
- **兼容当前主题**：胶囊复用 DSH 原生引用 chip 和 `conversation.input.reference.icon` 图标插槽，弹窗只用 `--dsw-alias-*` 主题变量，不覆盖宿主类名；与 dsh-claude-style 等换肤插件共存。
- **阈值可调**：在「设置 → 小插件合集 → 长文本粘贴折叠」下方可修改折叠阈值（100–1000000 字节，默认 3000），保存到 localStorage，改完立即对新粘贴生效。
- **默认开启**：可在「设置 → 小插件合集 → 长文本粘贴折叠」关闭；关闭时会把仍折叠的正文写回输入框，避免丢失。

### 插件更新

在「设置 → 小插件合集 → 插件更新」标签页：

- **自动检查**：打开「小插件合集」设置页即自动检查更新（即使停在「功能」标签页也在后台检查，切到「插件更新」时结果已保留）；5 分钟内重复打开会复用上次检查结果，手动点「检查更新」仍强制刷新。
- **来源优先级**：优先用 **npm / GitHub** 检查更新，并调用 DSH 自带的 `PluginManager.updateBundle` 执行更新（npm 包从配置 registry 更新，GitHub 装的可更新包按新 commit 更新）。只有 npm 与 GitHub 都无法访问（或 Host 路由不可用）时，才回退到 `dshmarket` 的公开更新 API v1 检查并更新；面板会显示当前来源或「已回退到 dshmarket」。
- **官方包对齐版本自动更新**：`@deepseek-ai/dsh*` 官方包的预发布版如果与当前运行的 DSH 版本完全一致（例如 DSH 0.4.1-alpha.1 配 sidechat 0.4.1-alpha.1），会直接作为可更新项（标「对齐当前 DSH 版本，可直接更新」）；其他预发布版仍只提示，不跨版本线。旧版本已经不兼容、`PluginManager.updateBundle` 拒绝替换的插件，更新前会先校验目标版本对当前 DSH 兼容，再用 DSH 内置的 pnpm 在 profile 目录执行 `pnpm add <包>@<版本> --save-exact` 直装（避免 PATH 里的其他 pnpm 版本改写 node_modules），成功后需重启 DSH 生效。
- **列出所有已安装插件**：每行显示图标、名称、描述、`包名 · v当前版本`；可更新的显示 `→ v新版本`，已最新的标「已是最新」，官方/内置/本地（link/file）插件标不可自动更新原因，检查失败显示错误，已停用会标出。
- **更新操作**：右上角「一键更新全部」与「检查更新」并排。打开页面自动检查，**检查完成前一键更新全部和单行更新都不可用**；检查完成后可「一键更新全部（N）」或单行「更新 / 重试」。更新中显示进度，结束后每行显示已更新 / 失败原因。
- **后台批次**：点更新后关闭设置页不会中断；重新打开「插件更新」会接回正在运行的批次，显示实时进度和最终结果，不需要重新检查，也不会重复发起更新。
- **生效提醒**：更新完成后若有插件需要刷新页面或重启 DSH 会明确提醒；需要刷新时提供「刷新页面」按钮，需要重启时提示用顶部「工具 → 重启 DSH」或重新打开应用。
- 官方/内置插件不会被当作可更新项，不会出现 `not-removable` 错误。

### 兼容性

在「设置 → 小插件合集 → 插件更新」标签页顶部的「DSH 兼容性检查」区域：

- 目标 DSH 版本用**下拉框选择**（当前运行版本 + npm 上已发布的 DSH 版本），切换后立即按该版本判定。
- 每个已安装插件行显示兼容结论：兼容 / 不兼容 / 未声明；判断依据优先 `engines.dsh`，没有则取 `@deepseek-ai/dsh*` 的 peer 范围。
- 升级 DSH 前选一个新版本号，就能提前看出哪些插件会被宿主拒绝、哪些没声明范围只能实测。
- Host 路由：`GET /api/dsh-sundry/compat?dsh=<version>`，与其他路由一样走宿主准入。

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

- **`功能 (6)`**：内置终端保活、桌面快捷操作、右键添加到对话、better-sidebar 添加到对话（@引用）、GitHub 总览（父开关下带左侧栏 / 右侧栏两个子开关）、长文本粘贴折叠，每个功能一行开关，状态存 localStorage。
- **`插件更新`**：插件更新列表与操作，以及顶部的 DSH 兼容性检查（见上）。

## 原理

- **内置终端保活**：内置终端 tab 类型注册时没有 `keepMounted`。侧边栏只保留 `keepMounted === true` 的正文；本功能在客户端启动时把该字段置为 `true`，并订阅注册表兜住注册顺序。
- **桌面快捷操作**：不依赖官方扩展点，监听 `[data-windows-menu]` 的 open shadow root 并向其 menubar 末尾追加「工具」按钮，官方两个按钮及其原生菜单保持不变。
- **右键添加到对话**：原生标签页用公开的 `contextMenus.register({ target: 'tab' })` 加菜单项，并通过 `ctx.conversation.input.for(binding.ctx).addReferences()` 插入引用；better-sidebar 用其公开的 `ctx.betterSidebar.registerFileAction()`，同样走 `addReferences`。
- **GitHub 总览**：Host 半新增只读路由 `GET /api/dsh-sundry/github-overview`（`action=list|detail|status`，同源、需登录）。列表优先用一条 `gh api graphql` 查询包含六组 search（author/involves 的 issue 与 PR 各合并为一组），失败时回退到六条 `gh api` search 查询加 `/notifications`，`Promise.allSettled` 汇总、按 `<owner>/<repo>#<number>` 去重；查询覆盖指派、待评审、我发出的 issue/PR、involves、仓库新 issue，以及 `is:closed involves:@me` 的已完成项。详情按需拉 issue/PR 与最近评论，三个请求并行发出；详情缓存 2 分钟，正文与评论各限制长度。左侧栏入口走 `sidebar.panellist`，右侧栏 tab 走 `ctx.sidebarRightTabs.register()` + `sidebar.right.pane.tab`，页面仍注册在 `main` 键 `dsh-sundry-github`；交接走 `ctx.conversation.input.for(binding.ctx).setDraft()` 与 `ctx.uiWorkspace.startSession({ prompt })`，均不自动发送。
- **长文本粘贴折叠**：在文档捕获阶段监听 `paste` / `beforeinput` 记录本次粘贴的文本，同时监听每个会话输入框草稿（`ctx.conversation.input.shell(sessionId)`）的 revision 变化；粘贴内容达到阈值（默认 ≥3000 字节，可在设置里改）时，通过 `inputTriggers.registerSource` 注册 `dsh-sundry-paste` 引用来源，把刚插入的那段文本原位替换为原生引用 chip，正文按 ref 保存在内存与 localStorage。提交时由该来源的 `codec.serialize(ref)` 展开为当前（可被弹窗编辑过的）正文；点击 chip 走 `openReference` 打开弹窗。输入框忙（`submitting` / `adjudicating`）拒绝插入时，会按 200ms 轮询重试直到成功或 5 分钟超时。
- **插件更新**：Host 半新增 `GET /api/dsh-sundry/market-updates?action=check&lang=…`（只读检查）、`POST ?action=update`（启动一次更新，立即返回 operationId）、`GET ?action=operation&id=…`（轮询结果），均为同源、需登录的 Host 路由。检查时读取 `PluginManager.listBundles()` 得到已安装插件，npm 来源优先请求 registry（及其 fallback）的精简 `/-/package/<name>/dist-tags`，不支持时回退到缩写 packument，GitHub 来源读取最新 commit 与 `package.json`；更新调用 `PluginManager.updateBundle()`，返回 `applied`（需刷新页面）或 `restart-required`（需重启）。客户端仅在这条直连路径不可用时回退到 dshmarket API v1。

## 文件结构

```
dsh-sundry/
  client.js                  构建产物（由 scripts/build-client.mjs 生成，勿手改）
  index.js                   Host 半：注册桌面重启路由、插件更新路由与 GitHub 总览路由
  restart.js                 桌面重启探测、令牌校验与 detached helper
  market-host.js             Host 半：npm/GitHub 检查与 PluginManager 更新
  github-overview-host.js    Host 半：gh 只读查询、总览合并与详情
  src/client/
    plugin.js                状态、features 对象、inject/apply 入口
    locales.js               中英文文案与版本号
    settings.js              设置页标签页、功能开关、标题行入口
    market-updater.js        插件更新列表与操作 UI
    market-logic.js          更新逻辑：直连/回退、API 调用、纯函数
    github-overview.js       GitHub 总览页面、左右侧栏入口、详情与交接
    github-overview-logic.js 总览纯函数：分组、排序、未读、摘要模板
    github-overview-api.js   总览 Host 路由的 fetch 封装
    desktop-menu.js          Windows 顶栏「工具」菜单
    file-reference.js        @引用工具函数
    add-to-chat-menu.js      原生文件标签页右键「添加到对话」
    better-sidebar-action.js better-sidebar 文件/文件夹右键「添加到对话（@引用）」
    paste-fold.js            长文本粘贴折叠：粘贴监听、胶囊插入、查看/编辑弹窗、发送展开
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
