# Changelog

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
