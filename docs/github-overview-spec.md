# dsh-sundry · GitHub 总览功能开发任务书

- 状态：已实现（1.6.0，侧栏入口改造）
- 目标仓库：`D:\项目\dsh工具\dsh-sundry`
- 目标版本：建议 `1.6.0`（新功能，次版本号）
- 运行环境：DSH `0.3.0-rc.4`，Windows 桌面端
- 任务类型：在现有 `dsh-sundry`「小插件合集」中新增第 5 个功能，不做独立插件、不做独立页面包

---

## 1. 背景

用户需要在一个地方看到自己 GitHub 上所有仓库的待处理事项，而不是每个会话、每个仓库分别配置。

现有方案的问题：

- `dsh-inbox-bridge`：按会话工作，通知只进接管的那个会话，换个会话就看不到。
- `dsh-plugin-github-issues`：按仓库工作，一次只能选一个仓库，且不主动提醒。
- `dsh-github-inbox`：账号级收件箱，但很久没更新，兼容性不确定。

因此决定在 `dsh-sundry` 中新增一个**全局 GitHub 总览**功能：

- 跨仓库汇总
- 有未读角标
- 能把 issue/PR 直接交给当前会话或新会话
- 默认不主动开模型回合，token 消耗接近 0

---

## 2. 已确认需求（P0）

1. **跨所有仓库汇总**
   - 在一个页面里看到当前 `gh` 登录账号相关的 issue/PR。
   - 至少覆盖：
     - 指派给我的 issue
     - 请求我评审的 PR
     - 提到我的未读通知
     - 我拥有仓库中新开的 issue（用于发现没人指派、也没 @ 我的新 issue）
   - 按仓库分组展示，同一 issue/PR 只出现一次。

2. **主动提醒 / 未读角标**
   - 左侧/顶部 GitHub 入口显示未读数量角标。
   - 未读来源：
     - GitHub notifications 中 `unread: true` 的线程
     - 本机上次查看之后新出现的 issue/PR
   - 已读状态只保存在本机，**不修改 GitHub 通知状态**。
   - 支持“全部标为已读”。

3. **能直接交给 agent**
   - 详情里提供两个动作：
     - `交给当前会话`：把 issue/PR 的结构化摘要放进当前会话输入框，**不自动发送**，用户确认后自己发送。
     - `新建会话`：在匹配的工作区新建会话，并把同一份摘要放进新会话输入框，同样不自动发送。
   - 摘要至少包含：仓库、编号、标题、链接、类型（issue/PR）、状态、标签、正文摘要。
   - 如果当前 DSH 版本没有可用的输入框插入 API，退化为“复制摘要到剪贴板 + 提示用户粘贴”，但必须记录这个限制。

4. **低打扰、低 token**
   - 关闭时：不注册入口、不轮询、不产生任何 GitHub 请求。
   - 开启后：只由 Host 调用本机 `gh` 拉数据，**不主动开模型回合**，不自动发送消息，不自动创建会话。
   - 默认关闭。
   - 默认每 5 分钟刷新一次；页面打开时立即刷新一次。
   - 同一时间只允许一个刷新在跑，避免重复请求。

---

## 3. 非目标（本版不做）

- 不做 GitHub 网页式完整筛选（标签、里程碑、assignee 多条件组合等）。
- 不做评论、改标签、改 assignee、关 issue、合并 PR 等写操作。
- 不做 GitHub App / OAuth 登录，只复用本机 `gh`。
- 不做移动端专门布局；页面在桌面端可用即可。
- 不把该功能做成独立插件或独立 bundle；它必须作为 `dsh-sundry` 的一个 feature 存在。

---

## 4. 设计原则

- 复用 `dsh-sundry` 现有结构：`src/client/plugin.js` 的 `features` 数组、`settings.js` 的功能行、`locales.js` 的中英文案、`scripts/build-client.mjs` 的 esbuild 构建。
- Host 半只做“读 GitHub + 返回 JSON”，不把 token 或原始 `gh` 输出送到浏览器。
- 页面只读 GitHub；所有“交给 agent”都是本地动作，不写 GitHub。
- 任何 GitHub 访问失败都不能让 DSH 崩溃或阻塞其它功能；UI 显示可重试的错误。
- 默认关闭；用户明确打开后才开始轮询。

---

## 5. 用户体验

### 5.1 入口

- 在 `conversation.header.leading` 注册一个 GitHub 图标按钮，作为全局入口。
- 按钮上显示未读数量（小圆点 + 数字；0 时不显示数字）。
- 点击按钮调用 `ctx.layout.selectPanel('dsh-sundry-github')`，打开总览主面板。
- 页面提供“返回对话”按钮，调用 `ctx.layout.selectPanel('conversation')`。

### 5.2 主页面

- 标题：`GitHub 总览`
- 顶部右侧：`刷新`、`全部已读`
- 副标题：`本机 gh · 每 5 分钟更新` + 最后更新时间
- 列表按仓库分组，组内按优先级排序：
  1. 请求我评审的 PR
  2. 指派给我的 issue
  3. 提到我的未读通知
  4. 我仓库中新开的 issue
- 每行展示：
  - 类型图标：Issue / PR
  - `owner/repo#123`
  - 标题
  - 原因标签：`待评审` / `指派给我` / `提到我` / `新 issue`
  - 更新时间
  - 未读小圆点（已读后消失）
- 点击行打开右侧详情栏或详情抽屉。

### 5.3 详情

- 标题、仓库、编号、类型、状态、作者、标签、更新时间
- 正文（可滚动；Markdown 可以按纯文本展示，首版不要求完整渲染）
- 按钮：
  - `交给当前会话`
  - `新建会话`
  - `在 GitHub 打开`（`shell.openExternal` 或普通链接）
- 详情数据按需加载，不在列表阶段把所有正文拉下来。

### 5.4 空状态 / 错误

- 空：`暂无待处理事项`
- 未登录 / gh 不可用：`GitHub 未连接，请确认加速器已开启且 gh auth status 正常`
- 限流：`GitHub 请求过于频繁，稍后重试`
- 错误不能遮住已有缓存数据；用顶部提示条显示，列表继续可看。

---

## 6. 数据来源与查询

### 6.1 前置条件

- 本机已安装 `gh`，并已登录 `Slammingbang`。
- 当前已确认的 scopes：`repo`、`read:org`、`notifications`。
- `gh` 能否联网依赖 GitHub 加速器运行；加速器未开时 Host 要返回可读错误，不要修改 hosts 或系统网络设置。
- 不打印、不落盘、不返回 token。

### 6.2 列表查询（首版）

Host 并发发起以下查询，`Promise.allSettled` 汇总；单个失败不影响其它来源。

1. 指派给我的 issue
   - `gh api --method GET /search/issues -f q="is:issue is:open assignee:@me sort:updated-desc" -f per_page=50`
2. 请求我评审的 PR
   - `gh api --method GET /search/issues -f q="is:pr is:open review-requested:@me sort:updated-desc" -f per_page=50`
3. 涉及我的 issue/PR（创建、被指派、被提及、评论过）
   - `gh api --method GET /search/issues -f q="is:issue is:open involves:@me sort:updated-desc" -f per_page=50`
   - `gh api --method GET /search/issues -f q="is:pr is:open involves:@me sort:updated-desc" -f per_page=50`
4. 我拥有仓库中新开的 issue
   - 先取当前登录名：`gh api user --jq .login`
   - `gh api --method GET /search/issues -f q="is:issue is:open user:<login> sort:created-desc" -f per_page=50`
   - “新”判断由客户端用 `lastSeenAt` 比较 `created_at`，不要把所有 open issue 当成未读。
5. 未读通知
   - `gh api /notifications?all=false&per_page=50`
   - 解析 `subject.type`（Issue / PullRequest）、`subject.title`、`repository.full_name`、`reason`、`updated_at`、`unread`。
   - `subject.url` 是 API URL，转成网页 URL：`https://github.com/<repo>/issues/<number>` 或 `/pull/<number>`。

> 上述查询是首版建议。实现者可以在当前 DSH / gh 版本上用 `gh api` 实测调整 query，但最终数据字段和去重规则必须满足第 7 节。

### 6.3 详情查询

- `gh api repos/<owner>/<repo>/issues/<number>`
- 如果返回 `pull_request`，再取 `gh api repos/<owner>/<repo>/pulls/<number>`（取标题、状态、base/head、checks 概要，可选）
- 评论首版取 `gh api repos/<owner>/<repo>/issues/<number>/comments?per_page=20`
- 详情失败时，列表行仍可打开 GitHub 网页作为兜底。

### 6.4 去重

- 唯一键：`<owner>/<repo>#<number>`。
- 同一键可能同时来自 search 和 notifications：
  - 保留一条
  - `reasons` 合并为数组
  - 优先级：`review_requested` > `assigned` > `mention` > `new_issue`
  - `unread` 取 `true` 优先
  - `updatedAt` 取较新值

---

## 7. 数据契约

Host 返回给 Client 的列表结构：

```json
{
  "ok": true,
  "fetchedAt": "2026-12-22T03:00:00.000Z",
  "login": "Slammingbang",
  "unreadCount": 3,
  "items": [
    {
      "key": "Slammingbang/dsh-lazy-mount#12",
      "type": "issue",
      "repo": "Slammingbang/dsh-lazy-mount",
      "number": 12,
      "title": "HTTP 503",
      "url": "https://github.com/Slammingbang/dsh-lazy-mount/issues/12",
      "state": "open",
      "author": "someone",
      "labels": ["bug"],
      "createdAt": "2026-12-20T10:00:00Z",
      "updatedAt": "2026-12-22T02:00:00Z",
      "reasons": ["new_issue"],
      "unread": true
    }
  ],
  "stale": false,
  "error": null
}
```

- `unreadCount` 是 GitHub 原始未读数（notifications + 命中未读标记的条目）；Client 还要用本机 `read` 列表减掉已读项后再显示角标。
- `stale: true` 表示本次刷新失败但返回了上次缓存；`error` 给用户看的短句。
- 详情接口返回 `{ ok, item, body, comments, error }`。

---

## 8. Host 实现

### 8.1 新文件

`github-overview-host.js`

导出：

```js
export const GITHUB_OVERVIEW_ROUTE = '/api/dsh-sundry/github-overview'
export function createGithubOverviewHandler(options = {}) { /* ... */ }
```

### 8.2 路由

在 `index.js` 中按现有 `market-host.js` 的方式注册：

```js
ctx.effect(() => ctx.webServer.register({
  kind: 'exact',
  path: GITHUB_OVERVIEW_ROUTE,
  auth: 'required',
  handler: withAdmission(ctx, handler),
}), 'dsh-sundry: github overview route')
```

### 8.3 调用 gh

使用 `node:child_process` 的 `execFile`：

```js
execFile('gh', args, {
  timeout: 15000,
  windowsHide: true,
  maxBuffer: 8 * 1024 * 1024,
  env: { ...process.env, GH_PROMPT_DISABLED: '1', NO_COLOR: '1' },
})
```

- 只用参数数组，不拼 shell 字符串。
- `repo` 参数必须校验 `^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$`；`number` 必须为正整数。
- 结果只解析 JSON；失败时读取 stderr，但只返回简短错误码，不把完整 stderr 回给浏览器（避免偶发 token/凭据信息）。
- 任何 `gh` 失败都返回 `{ ok: false, error: 'gh-unavailable' | 'gh-auth' | 'rate-limit' | 'timeout' }`，由客户端映射文案。

### 8.4 缓存

- 进程内缓存 `{ at, data }`，TTL 60 秒。
- `force=1` 时跳过缓存。
- 并发请求复用同一个进行中的 Promise，避免每次点击都起一堆 `gh`。
- 缓存只存列表元数据，详情另取。

### 8.5 路由参数

- `GET /api/dsh-sundry/github-overview?action=list&force=1`
- `GET /api/dsh-sundry/github-overview?action=detail&repo=owner/name&number=12&type=issue`
- `GET /api/dsh-sundry/github-overview?action=status`

`status` 返回：`{ ok, gh: boolean, login, scopes, lastFetchAt, error }`，供设置页显示连通状态。

---

## 9. Client 实现

### 9.1 新文件

- `src/client/github-overview.js`：页面、列表、详情、handoff 按钮
- 可选 `src/client/github-overview-api.js`：`fetch` 封装、错误映射
- 可选 `src/client/github-overview-logic.js`：去重、排序、未读计算纯函数

### 9.2 注册入口与页面

- 在 `src/client/plugin.js` 的 `plugin.inject` 中补充 `layout`、`uiWorkspace`（如果当前版本没有这两个服务则按实际可用 API 替代，并在交付说明记录）。
- 在 `src/client/plugin.js` 的 `features` 数组新增：

```js
const githubOverview = {
  id: 'github-overview',
  titleKey: 'githubOverviewName',
  noteKey: 'githubOverviewNote',
  toggleTitleKeys: ['githubOverviewToggleOn', 'githubOverviewToggleOff'],
  enabled: () => githubOverviewEnabled,
  subscribe: subscribeGithubOverview,
  setEnabled: setGithubOverviewEnabled,
  settingsRow: true,
  install(ctx, translate) { /* 注册 header leading 按钮 + main 页面 + 轮询 */ },
}
```

- `main` 页面注册：
  - `ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'dsh-sundry-github' }, GithubOverviewPage))`
- 入口按钮：
  - `ctx.slots.inject('conversation.header.leading', () => ctx.slots.register({ name: 'conversation.header.leading' }, GithubEntryButton))`
- 具体 registration 字段以当前 DSH Slot API 为准；实现前先 `cordis_inspect` 查 `main` 和 `conversation.header.leading` 的 catalog。

### 9.3 状态与存储

localStorage 键：

- `dsh-sundry:github-overview`：`'1'` / `'0'`，默认 `'0'`
- `dsh-sundry:github-overview:last-seen`：ISO 时间字符串
- `dsh-sundry:github-overview:read`：JSON 数组，保存已读 `key`

首次开启时把 `last-seen` 设为当前时间，避免历史 issue 全部打成未读。

### 9.4 轮询

- feature 启用后启动一个 `setInterval`，每 5 分钟调用 `action=list`。
- 页面打开时立即调用一次。
- 页面隐藏（`document.hidden`）时暂停列表刷新，但保留入口角标的上次值；用户回到页面或切回 DSH 时刷新。
- feature 关闭时清掉 interval、移除页面和入口、停止所有请求。
- 绝不从客户端调用模型；不创建 turn；不自动发送消息。

### 9.5 Handoff

- `交给当前会话`：
  - 取当前 session：`ctx.sessions` / `ctx.conversation` 现有 API。
  - 获取 `ctx.conversation.input.for(binding.ctx)`。
  - 把固定格式文本放进输入框；不自动发送。
  - 若输入框不可用，复制到剪贴板并提示“已复制到剪贴板”。
- `新建会话`：
  - 用 `ctx.uiWorkspace.startSession(workspaceId)` 或当前 DSH 等价 API 新建会话。
  - 新会话打开后把同一段文本放进输入框；不自动发送。
  - 找不到匹配工作区时，退化为复制到剪贴板。
- 固定文本模板：

```text
请处理这个 GitHub {issue|PR}：
- 仓库：{owner/repo}
- 编号：#{number}
- 标题：{title}
- 链接：{url}
- 状态：{state}
- 标签：{labels}
- 摘要：{body 前 1000 字}

请先阅读 issue/PR 全文和仓库现状，给出处理方案；未经我确认不要直接改代码或提交。
```

- `新建会话` 的 workspace 选择优先级：
  1. 当前会话的 workspace
  2. 标题/路径匹配仓库名的 workspace
  3. 最近使用的 workspace
- 首版允许“新建会话只能预填、不自动发送”的实现。

---

## 10. 文件改动清单

必须修改：

- `package.json`
  - version → `1.6.0`
  - `files` 增加 `github-overview-host.js`
  - 如新功能依赖 0.3.0 以上 API，`engines.dsh` 从 `>=0.2.3` 调到 `>=0.3.0`（先确认兼容性）
- `index.js`
  - import `createGithubOverviewHandler`
  - 注册 `/api/dsh-sundry/github-overview`
- `src/client/plugin.js`
  - 新增 `githubOverviewEnabled` 状态、feature 对象、`features` 数组、`settingsStates`
  - `plugin.inject` 增加 `layout`、`uiWorkspace`（以实际 API 为准）
- `src/client/settings.js`
  - 增加第 5 个功能行（默认关闭）
- `src/client/locales.js`
  - 中文/英文文案
  - 同步 `VERSION` 与 `package.json`（当前两者可能不一致，先核对）
- `README.md` / `README.en.md`
  - 功能说明、默认关闭、依赖 `gh`、加速器提示
- `CHANGELOG.md`
  - 1.6.0 条目

新增：

- `github-overview-host.js`
- `src/client/github-overview.js`
- 可选：`src/client/github-overview-api.js`、`src/client/github-overview-logic.js`

不改：

- `restart.js`、`market-host.js`、现有 4 个 feature 的行为
- `cordis.patch.yml`（仍只有一行 bundle 插入）

---

## 11. 安全与边界

- 所有 GitHub 请求只读；不评论、不合并、不改标签、不改 state。
- 已读状态只写 localStorage；不调用 GitHub 的 mark-read / notifications PATCH。
- Host route 必须 `auth: 'required'`；沿用 `withAdmission`。
- 不把 `gh` token、完整 stderr、原始响应头写入日志或页面。
- `repo` / `number` 参数严格校验，避免命令注入。
- 默认关闭；关闭时不发请求。
- 轮询上限：5 分钟一次；错误时退避到 15 分钟，不要每分钟重试。
- 页面数据只保存在内存 + localStorage；不写入项目目录。

---

## 12. 验收清单

### 构建与基础

- [ ] `node --check github-overview-host.js` 通过
- [ ] `node --check src/client/github-overview.js` 通过
- [ ] `npm run build` 成功，`client.js` 更新
- [ ] `package.json` / `locales.js` 版本一致
- [ ] 现有 4 个功能开关仍正常

### 功能

- [ ] 设置页出现 `GitHub 总览` 行，默认关闭
- [ ] 开启后顶部/左栏出现 GitHub 入口和未读角标
- [ ] 页面能显示至少两个仓库的 issue/PR
- [ ] 同一 issue 只出现一次，原因标签合并正确
- [ ] 点击条目能加载详情正文
- [ ] `交给当前会话` 能把摘要放进当前输入框，不自动发送
- [ ] `新建会话` 能打开新会话并预填摘要，不自动发送
- [ ] `全部已读` 后角标清零，刷新页面仍保持已读
- [ ] 关闭开关后入口消失、页面不可打开、无 GitHub 请求
- [ ] 断网 / 加速器关闭时显示错误，不崩溃、不遮挡缓存

### 安全

- [ ] Host route 未登录返回 401/403
- [ ] 浏览器看不到 token
- [ ] 日志没有 token / 凭据
- [ ] 没有对 GitHub 的写请求

### 性能

- [ ] 页面首次打开 2 秒内显示缓存或加载态
- [ ] 每 5 分钟最多一轮刷新；同一时间只一个刷新
- [ ] 不产生模型调用 / 不创建 turn

---

## 13. 交付说明

- 完成后请在本文件末尾追加：实际改动的文件、版本号、测试命令与结果、未验证项。
- 不要提交、推送、发布 npm；等用户明确要求后再做。
- 如果 `conversation.header.leading`、`main` 或 handoff API 与文档假设不一致，先记录实际 API 和替代方案，再继续实现；不要为了凑文档而改 DSH 源码。
- 如果实现发现该功能对 `dsh-sundry` 包体/权限影响过大，先停下来向用户说明，再决定是否拆成独立 bundle。

---

## 14. 给实现工作区的简短提示

这个任务的重点不是 UI 多漂亮，而是三件事：

1. **跨仓库**：一个页面看全，不是按会话/按仓库分。
2. **低打扰**：默认关闭，Host 拉数据，不自动开模型回合。
3. **能交给 agent**：点 issue 后摘要进输入框，用户自己按发送。

先做最小可用版本，再迭代详情和样式。

---

## 15. 交付说明（实现后追加）

### 实际改动文件

- `package.json`：版本 `1.6.0`；`files` 增加 `github-overview-host.js`；`engines.dsh` 改为 `>=0.3.0-rc.4`（与运行版本一致，`>=0.3.0` 会拒绝当前 rc 版）；描述与关键词补充 GitHub 总览。
- `index.js`：引入并注册 `GITHUB_OVERVIEW_ROUTE`，`auth: 'required'` + `withAdmission`。
- `github-overview-host.js`（新增）：`gh` 只读查询、`Promise.allSettled` 汇总、`<owner>/<repo>#<number>` 去重、通知原因映射、详情、status、60 秒缓存、单飞刷新、repo/number 校验；导出 `createGithubOverviewHandler` 与可测试的纯函数。
- `src/client/github-overview.js`（新增）：左侧栏 `sidebar.panellist` 入口与未读角标、右侧栏 `ctx.sidebarRightTabs` tab（`sidebar.right.pane.tab` 页面体、guide 卡片）、`main` 页面、分类筛选（全部/待评审/指派给我/我发出的/回复我的/提到我/我参与的/新 issue/已忽略）、仓库分组、详情、5 分钟轮询/15 分钟退避、全部已读、交给当前会话/新建会话；详情底部固定操作栏含返回列表/复制链接/忽略，正文在中间独立滚动，忽略状态只存 localStorage 且可从「已忽略」分类恢复；页面改为卡片式布局。
- `src/client/github-overview-logic.js`（新增）：分类顺序、排序、分组、未读计算、相对时间、交接摘要模板（纯函数）。
- `src/client/github-overview-api.js`（新增）：Host 路由 fetch 封装与错误码。
- `src/client/plugin.js`：GitHub 总览父开关 + 左侧栏/右侧栏两个子开关状态、共享 runtime、feature 对象、`settingsStates`，`inject` 增加 `layout`、`uiWorkspace`、`workspaces`、`sidebarRight`。
- `src/client/settings.js`：第 5 个功能行与开关状态。
- `src/client/locales.js`：中英文案；`VERSION` 同步为 `1.6.0`。
- `README.md` / `README.en.md`：功能说明、默认关闭、`gh`/加速器依赖、文件结构。
- `CHANGELOG.md`：`1.6.0` 条目。

### 实际 API 与文档假设的差异

- `conversation.header.leading` 不再使用；DSH `0.3.0-rc.4` 提供左侧栏 `sidebar.panellist`（配合 `sidebar.panellist.trailing` 未读角标）与右侧栏 `ctx.sidebarRightTabs.register()` + `sidebar.right.pane.tab` 页面槽位，作为替代入口。
- 左右入口由「GitHub 总览」父开关与左侧栏/右侧栏两个子开关控制；父开关关闭时全部停止，父开关开启时重置两个子开关为开，任一子开关开启都会启动同一个数据 polling runtime。
- `main`（keyed）槽位存在，key 为 `dsh-sundry-github`；`ctx.layout.selectPanel(id | null)` 存在。
- `ctx.sidebarRight.openTab(kind)` 存在，用于从主页面打开右侧栏 tab；右侧栏 tab 通过 `useTabInfo().tab.actions.close()` 关闭。
- 分类来源：`gh search` 的 `author:@me`（我发出的）、`involves:@me`（我参与的）、`review-requested:@me`、`assignee:@me`、`user:<login>`（新 issue），加上 notifications 的 reason 映射（comment -> 回复我的、author -> 我发出的、mention/team_mention -> 提到我）。
- `ctx.uiWorkspace.startSession(workspaceId, { prompt, whenDraftExists: 'append' })` 存在，可用于新建会话预填摘要。
- `ctx.conversation.input.for(binding.ctx)` 提供 `setDraft(text)` / `focus()`；当前会话通过 `ctx.sessions.list` 中 `retainedBy.mainView > 0` 的条目判定（`ISessions` 未公开 current 选择）。
- 未使用文档中“若没有输入框 API 就只复制剪贴板”的退化路径作为主路径；输入框不可用或抛错时才复制到剪贴板并提示。

### 测试命令与结果

- `node --check github-overview-host.js`：通过。
- `node --check src/client/github-overview.js` / `github-overview-logic.js` / `github-overview-api.js` / `plugin.js` / `settings.js` / `locales.js`：通过。
- `npm run build`：成功，`client.js` 更新（约 169 KB）。
- 真实 `gh` 验证（账号 Slammingbang，scopes `delete_repo,gist,notifications,read:org,repo`）：
  - `collectStatus()`：`ok:true, gh:true, login:'Slammingbang'`。
  - `collectOverview()`：`ok:true`，返回 1 条 issue（`AlLHHH/dsh-perf-boost#4`）。
  - `collectDetail()`：正文 1484 字、2 条评论。
- fake-gh 单元测试：列表缓存复用、通知与 search 同键合并（reasons 合并、unread 优先、updatedAt 取新）、`repo` 校验（`o/r` 通过，`../x`/`o/..`/`o/r/extra` 拒绝）、detail、status 均通过。
- 纯逻辑测试：未读（new_issue 按 lastSeenAt，本地 read 优先，notification unread 优先）、排序（review > assigned > new_issue）、分组、read 解析、摘要截断 1000 字，均通过。
- 客户端 bundle 伪上下文加载：验证父开关关闭时零注册；父开 + 左开/右关只注册左侧栏与 main；父开 + 左关/右开只注册右侧栏 tab；双开全部注册。`sidebar.panellist`、`sidebar.panellist.trailing`、`main`、`sidebar.right.pane.tab` 与右侧 guide 类型均按开关独立注册。
- 真机 UI：左侧栏出现带 GitHub 图标的「GitHub 总览」入口，右侧栏 guide 出现「GitHub 总览」卡片；页面标题、副标题、刷新/全部已读/返回对话、空状态、错误提示条正常。
- 分类：真实 `gh` 已验证 `authored`/`involved` 查询能合并出结果；分类标签与筛选逻辑在代码与纯函数测试中覆盖（全部/待评审/指派给我/我发出的/回复我的/提到我/我参与的/新 issue）。
- 详情与忽略：详情面板拆成固定头部 + 可滚动正文 + 固定底部操作栏；`已忽略` 分类与 `dsh-sundry:github-overview:ignored` localStorage 逻辑已实现，bundle 构建通过。
- 本地测试服务器：`tmp/github-overview-server.mjs` 复用 `createGithubOverviewHandler`，`action=status` 返回 `ok:true, login:Slammingbang`；随后 Windows 锁屏，未能在页面上完成列表/详情点击验证（测试文件已删除）。

### 未验证项

- 未在运行中的 DSH 里重启 Host 半，因此 `/api/dsh-sundry/github-overview` 的**真实进程内路由**未做浏览器端到端请求验证（Host handler 已用真实 `gh` + fake request/response 测过；client 已用本地 HTTP 测试服务器验证 status，列表/详情页面未完成点击验证）。
- 右侧栏 tab 的页面体未在真机点击展开验证（只验证了右侧 guide 卡片和 bundle 注册）。
- 分类筛选条、详情返回列表/底部按钮、单条忽略的实际视觉效果未在真机截图确认（逻辑与构建已验证）。
- 未验证真实页面上的列表行点击/详情/交给当前会话/新建会话的最终视觉效果与输入框写入（页面打开验证时 Host 未重启，且随后 Windows 锁屏）。
- `npm publish`、提交、推送均未执行（按要求等用户明确要求）。
