# Changelog

## 1.6.4 — 2026-12-24

- 修复：设置页标题显示的插件版本号写死在 `locales.js`，发版时不会跟着 `package.json` 走（界面仍显示 1.6.2）。改为构建时由 `scripts/build-client.mjs` 从 `package.json` 注入 `__DSH_SUNDRY_VERSION__`，以后发版只改一个地方。

## 1.6.3 — 2026-12-24

- 设置页新增「兼容性」标签：读取 profile 里全部已安装插件声明的 DSH 兼容范围（优先 `engines.dsh`，否则 `@deepseek-ai/dsh*` 的 peer 范围），对照当前或手输的目标 DSH 版本给出兼容/不兼容/未声明；升级 DSH 前可先填新版本预判哪些插件会被拦。Host 新增 `GET /api/dsh-sundry/compat?dsh=<version>`，与其他路由一样走宿主准入。

## 1.6.2 — 2026-12-23

- 修复：GitHub 总览设置页「左侧栏入口 / 右侧栏入口」子开关的点击回调把本地显示状态覆盖成 `undefined`，导致父开关打开后两个子开关看起来始终关闭。现在父开关打开默认左右都开启，子开关可单独开关并正确显示。

## 1.6.1 — 2026-12-22

- 性能：客户端 bundle 开启 esbuild 压缩，`client.js` 从约 189 KB 降到约 115 KB（减少约 39%）。
- 性能：GitHub 总览优先用一条 `gh api graphql` 查询包含 5 组 search（author/involves 的 issue 与 PR 各合并为一组），GraphQL 不可用时回退到 5 条 REST search；缓存登录名 30 分钟，详情页的 issue、PR、评论请求改为并行，状态查询也改为并行；Host 列表缓存从 60 秒延长到 4 分钟。
- 性能与稳健性：GitHub 总览详情缓存加 2 分钟 TTL，正文限制 64KB、单条评论限制 8KB，避免超大 issue 拖慢面板；客户端 `plugin.inject` 从 10 个硬依赖缩减为 `locale`/`slots`，其余服务按功能通过 `ctx.inject` 可选注入，单个服务缺失只停用对应功能。
- 性能：插件更新检查的 npm 查询优先走 `/-/package/<name>/dist-tags` 精简接口，失败时才回退到 packument（并请求缩写格式），避免下载完整版本历史；客户端 5 分钟内复用检查结果，更新成功后自动失效。
- 性能：GitHub 总览样式改为功能启用后才注入；列表过滤、分类计数与未读角标增加 `useMemo` 缓存；设置页的 7 个状态订阅合并为 1 个；桌面「工具」菜单的 DOM 观察器仅在功能开启时运行，并合并同一微任务内的多次挂载请求。

## 1.6.0 — 2026-12-22

- 新功能：**GitHub 总览**（默认关闭）。左侧栏增加带未读角标的 GitHub 入口，右侧栏增加 GitHub 总览 tab；设置页用一个父开关控制总功能，下面带左侧栏 / 右侧栏两个子开关，父开关打开时默认两个子开关都开启，左右可单独关闭后再控制各入口。列表按仓库分组，同一 issue/PR 只出现一次，原因标签合并。
- 分类筛选：全部、待评审、指派给我、我发出的、回复我的、提到我、我参与的、新 issue、已忽略；Host 查询新增 `author:@me` 的 issue/PR、`involves:@me` 结果和 notification 的 comment/author 原因映射。
- 详情修复：底部固定操作栏含「返回列表 / 交给当前会话 / 新建会话 / 在 GitHub 打开 / 复制链接 / 忽略」，正文在中间区域独立滚动；单条忽略只写 localStorage，可在「已忽略」分类恢复。
- 页面改为卡片式布局：品牌图标 + 标题、分组卡片、状态标签、悬停高亮、详情卡与粘性操作栏；右侧栏使用窄屏单栏布局。
- 未读只在本机计算：GitHub notifications 的未读线程 + 本机上次查看后新建的 issue；已读状态只写 localStorage，不改 GitHub 通知，支持「全部已读」。
- 详情按需加载正文和最近 20 条评论；「交给当前会话」把结构化摘要放进当前输入框，「新建会话」在工作区打开新会话并预填摘要，两者都不自动发送，也可直接在 GitHub 打开。
- Host 半新增只读路由 `GET /api/dsh-sundry/github-overview`（`action=list|detail|status`），使用本机 `gh` CLI 和参数数组调用，不向浏览器返回 token 或原始输出；列表 60 秒内存缓存、并发请求复用同一个 Promise，`repo`/`number` 严格校验。
- 低打扰：开启后每 5 分钟刷新一次，页面打开立即刷新，同一时间只允许一个刷新；请求失败退避到 15 分钟并保留上次缓存。关闭时不注册入口、不轮询、不发任何 GitHub 请求。
- 版本号同步为 `1.6.0`；`engines.dsh` 调整为 `>=0.3.0-rc.4`。

## 1.5.13 — 2026-12-18

- 默认值：「内置终端保活」改为**默认关闭**（此前 localStorage 无记录时默认开启）。已有用户存过 `1`/`0` 的继续按存储值走，不受影响；新装用户需要到「设置 → 小插件合集」手动打开。
- 插件更新：官方包这类「已装版本高于 npm `latest`」的情况，检查结果里多带一个预发布提示。宿主读取同一份 npm 元数据的 `dist-tags`（`next` / `alpha` / `beta` / `canary`），若有严格高于已装版本的预发布版，就记录 `prereleaseVersion`；设置页在对应行显示「有更新的预发布版 vX，可手动对齐」，不再只显示「已是最新」。这是提示，不会自动更新，也不会跨版本线安装。

## 1.5.12 — 2026-12-18

- 安全：两条 HTTP 路由接入 DSH 宿主准入，与 dsh-lazy-mount 同款做法。处理器先看宿主是否已把准入结论作为 `peer` 传入（`auth: 'required'` 生效时就有）；没有才自己向 `connection` 服务要决定——新版用 `admit()`，老版本回退 `requestRejection()`，两者都不可用时返回 503 **失败关闭**，不放行。拒绝状态原样回 401/403。

## 1.5.11 — 2026-12-18

- 合规：`package.json` 增加 `engines.dsh: ">=0.2.3"`。两条 HTTP 路由本来就声明了 `auth: 'required'`，但该字段只在 DSH 0.2.3+ 生效；限定引擎范围后，0.2.2 及更早版本不会安装本插件，路由准入不再有缺口。用于满足插件市场的路由披露规则。

## 1.5.10 — 2026-12-17

- 修复 1.5.9 弹层挂到 `<html>` 后，键盘输入后点「工具」出现的白色焦点描边（`popover.focus()` 触发了 `:focus-visible` 默认 outline）：弹出层加内联 `outline: none !important` 及 `outline-offset: 0`，菜单项仍保持各自无 outline。

## 1.5.9 — 2026-12-17

- 修复「在输入框打字后点工具，菜单偶尔变成圆角玻璃风」：根因是 dsh-claude-style 在 `document.body` 上挂了 `MutationObserver`，我们的弹层 append 到 body 时会触发它在 composer 活跃状态下重跑整套主题处理。现在弹层挂到 `document.documentElement`（html）而不是 body，主题的 body 观察器看不到它；同时悬停/聚焦高亮改由内联 `!important` 驱动（不依赖可能被主题覆盖的 CSS `:hover`）。

## 1.5.8 — 2026-12-17

- 修复「工具」菜单偶发被皮肤插件改成圆角大边距样式：弹出层改用 id 选择器并把全部关键视觉属性写成内联 `!important`（宽度/内边距/圆角/背景/阴影/字体/颜色），菜单项同样内联锁定布局与字体，彻底盖过主题的异步样式（包括内联样式）。固定为原生平面深色菜单效果（第二个截图）。

## 1.5.7 — 2026-12-17

- 修复：「工具」菜单样式偶发被皮肤插件（Claude Style）覆盖成圆角玻璃风。给弹出层和菜单项的全部关键样式加 `!important` 并重置主题可能带上的字重/字距/阴影/transform，弹出层同时标记 `data-plugin="dsh-sundry"`；设置页样式表沿用上一版的 `data-plugin` 标记。之后无论皮肤是否在场、何时注入，都固定为原生平面深色样式。

## 1.5.6 — 2026-12-17

- 桌面顶栏「工具」下拉新增第三项「更新内容」：点击在浏览器新标签页打开当前运行 DSH 版本对应的 GitHub Release 页面（`dsh-v<version>`，版本从 `window.__DSH_BOOT__.release.version` 读取；读不到时回退到 releases 列表）。1.5.5 误把入口放在设置页标题行，现移回工具菜单；设置页标题行保持 `GitHub` 与 `问题反馈` 两个按钮。
- 修复：设置页注入的样式表补上 `data-plugin="dsh-sundry"` 标记，避免皮肤插件把它当作外来样式处理；桌面「工具」菜单恢复原有原生样式。

## 1.5.4 — 2026-12-17

- 界面：设置页标题行右侧新增 `GitHub` 和 `问题反馈` 两个胶囊按钮（样式对齐 dsh-lazy-mount 标题行入口：描边淡底、图标 + 文案、悬停高亮），分别打开 dsh-sundry 仓库与 issues，新标签页打开。

## 1.5.3 — 2026-12-17

- 调整：打开「小插件合集」设置页即自动检查更新（即使停在「功能」标签页也会在后台检查，切到「插件更新」时结果已保留）。检查完成前「一键更新全部」和单行更新保持禁用；检查完成后才可更新。

## 1.5.2 — 2026-12-17

- 调整「插件更新」标签页：「一键更新全部」移到右上角与「检查更新」并排；打开标签页不再自动检查，未点击「检查更新」并完成前，一键更新全部和单行更新都不可用（按钮置灰，提示先检查）。

## 1.5.1 — 2026-12-17

- 修复：客户端请求 Host 路由时 `resolveApiPath` 只取了 URL 的 `pathname`，把 `?action=check&lang=…` 查询串丢掉，导致请求永远命中「unknown action」并静默回退到 dshmarket，看起来像「npm/GitHub 不可达」。现在保留 `pathname + search + hash`；直连、单行更新、dshmarket 回退的轮询查询串都恢复正常。
- Host 检查优化：`registries()` 每次检查只读取一次并共享给全部包；单次查询失败不再拖慢其余。

## 1.5.0 — 2026-12-17

- 设置 → 小插件合集改为标签页：`功能 (N)` 保留原功能开关；新增 `插件更新` 标签页（默认不触发检查，首次点开才检查并保留结果）。参考 dsh-lazy-mount 的行样式，列出**所有已安装插件**的图标、名称、描述、当前版本；可更新的显示 `当前版本 → 新版本`，已最新的标「已是最新」，官方/内置/本地插件标不可自动更新原因。
- **优先从 npm / GitHub 检查更新**（Host 半 `GET /api/dsh-sundry/market-updates?action=check`），更新走 DSH 自带的 `PluginManager.updateBundle`（npm 包从配置 registry 更新，Git GitHub 插件按新 commit 更新），不依赖 dshmarket。
- **回退**：只有当 npm 与 GitHub 都无法访问（或 Host 路由不可用）时，才回退到 dshmarket 公共更新 API v1 检查并更新，并在面板上标明「已回退到 dshmarket」。
- 「一键更新全部」逐个更新并显示进度/结果，也可单行「更新/重试」；完成后若有插件需要刷新页面或重启 DSH 会明确提醒（刷新提供按钮）。
- 官方内置插件、本地 link/file 等无法经 npm/GitHub 常规更新的包不会被当作可更新项，不会再现 `not-removable` 错误。

## 1.4.0 — 2026-12-16

- 工程重构：客户端代码拆分为 `src/client/**` 多模块（locales / file-reference / desktop-menu / add-to-chat-menu / better-sidebar-action / settings / plugin），用 esbuild 打包成单个 `client.js`（`npm run build`，`prepack` 自动构建）。产物与加载方式不变（仍是 `window.__ModuleLoader__.load` 单入口）。纯结构变更，功能不变。

## 1.3.8 — 2026-12-16

- 拆分：把「better-sidebar 添加到对话（@引用）」拆成独立功能，设置 → 小插件合集里单独一行开关。因为它依赖 `dsh-better-sidebar`：未安装时该功能不注册任何条目；安装后由 `ctx.inject(['betterSidebar'])` 等它加载再挂上。原来的「右键添加到对话」只负责 DSH 原生标签页右键。

## 1.3.7 — 2026-12-16

- 调整：`@` 图标改为普通字重（不加粗）。

## 1.3.6 — 2026-12-16

- 调整：两处「添加到对话」菜单项前面加 `@` 小图标——better-sidebar 文件右键的「添加到对话（@引用）」和 DSH 原生右侧标签页右键的「添加到对话」。

## 1.3.5 — 2026-12-16

- 新增：在 `dsh-better-sidebar` 的文件树右键菜单里贡献一条「添加到对话（@引用）」，插入真正的 `@文件` 引用 chip。走 better-sidebar 公开的 `ctx.betterSidebar.registerFileAction()`，不改它的打包文件，升级不丢。它自带那条「添加到对话」仍保留（那是纯文本追加），本开关关闭时两条都不再显示（自带那条不受本插件控制）。

## 1.3.4 — 2026-12-16

- 「添加到对话」升级为可开关功能：设置 → 小插件合集里新增独立开关（状态存 localStorage，默认开启），关闭会立即从标签页右键菜单移除这一项。功能逻辑不变：文件标签页右键底部插入 `@文件` 引用、不发发送。

## 1.3.3 — 2026-12-16

- 新增「添加到对话」：右侧栏打开的文件标签页右键菜单底部多一条原生菜单项，点击把该文件作为 `@文件` 引用插入它所属会话的输入框（保留现有草稿、不发发送）。复用内置文件右键「添加到对话」的引用逻辑；仅对文件类标签出现，非文件标签（终端/指南等）不显示，草稿不可编辑时置灰。

## 1.3.2 — 2026-12-16

- 「工具」下拉不再套用网页皮肤（Claude Style）的玻璃底板和网页字体，改为对齐 DSH 自带标题栏菜单（应用/编辑）：不透明系统菜单底色、Segoe UI / Microsoft YaHei UI 12px、28px 行高、整行高亮、紧贴标题栏弹出。
- 明暗随 Electron `nativeTheme`（即 DSH「外观」设置，可选浅色/深色/跟随系统），与原生标题栏菜单同步切换。

## 1.3.1 — 2026-12-15

- 对齐 DSH 原生菜单材质：「工具」下拉改为官方同款玻璃底板（`--dsw-menu-surface-fill` + `--dsw-menu-backdrop-filter`）、外层 16px 圆角、4px 内边距、34px 行高、12px 条目圆角与官方悬停色；文字不再透出背景页内容。
- 下拉定位与宿主菜单一致，距标题栏 4px；样式对齐官方 `Menu`/`MenuSurface` 规则。

## 1.3.0 — 2026-12-15

- 新增 `desktop-quick-actions`（默认开启，可在设置 → 小插件合集关闭）：在 Windows 桌面端原生顶部菜单栏「应用」「编辑」后追加「工具」菜单，含「刷新 DSH」（只重载页面）和「重启 DSH」（结束整个应用并重新打开）。
- 重启走 Host 路由 `GET/POST /api/dsh-sundry/desktop?action=status|restart`：仅本机环回、需当前启动随机令牌；helper 等旧主进程退出后再启动同一 exe，不依赖系统 Node。重启前有确认提示，运行中任务会被中断；纯 Web/`dsh web` 环境拒绝重启。
- 设置页功能列表改为通用行组件，终端保活与桌面快捷操作各有独立开关（状态存 localStorage）。

## 1.2.0 — 2026-12-15

- 重新加入 `terminal-keepalive`（实验性）：给内置 terminal tab 补 `keepMounted`，切会话/切 tab 时不再卸载 xterm、不再重放整屏快照。DSH 0.3.0 上隐藏终端仍写输出，终端多或输出大时可能卡顿，可关闭插件停用。
- 设置页功能行改为开关（样式对齐 dsh-lazy-mount）：开关状态存 localStorage，关闭时恢复终端 tab 定义原值。

## 1.1.0 — 2026-12-15

- 移除 `terminal-keepalive`。DSH 0.3.0 已内置终端视图保活（视图在 DOM 卸载后存活、窗口持有进程、重挂载只重放一次快照）；强制 `keepMounted` 会让隐藏的 xterm 实例持续写输出，执行命令输出多时卡死页面。
- 新增合集概览页（`settings.section`）：设置侧栏出现「小插件合集」，显示版本、功能列表与已移除功能及原因；插件页 `dsh-sundry` 详情同样显示。
- `1.0.0` 不再推荐使用。

## 1.0.0 — 2026-12-11

- 首个发布版本。
- 并入原 `dsh-terminal-keepalive`：新增 `terminal-keepalive` feature，给内置终端 tab 补 `keepMounted`。
- 目录规划为可发布结构：`locale/`（中英显示元数据）、`icon.svg` 与 `assets/` 位图图标、双语 README、LICENSE、CHANGELOG。
