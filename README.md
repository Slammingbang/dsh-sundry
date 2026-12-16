# 小插件合集 · dsh-sundry

[English](README.en.md) ｜ 简体中文

> 日常 DSH 小改动的合集；当前含实验性内置终端保活，以及 Windows 桌面端顶部原生菜单栏的「工具」菜单（刷新 DSH / 重启 DSH）。

## 功能

### 内置终端保活（实验）

给内置的 `terminal` tab 类型补 `keepMounted`，切换到别的会话或侧边栏 tab 时不再卸载终端正文、不再整屏重放快照。

**代价**：DSH 0.3.0 已自己保留终端进程和视图，强制常驻后隐藏的 xterm 仍会接收并写入输出。终端开得多或命令输出很大时可能反而卡顿；一旦卡顿，在设置 → 小插件合集里关掉「内置终端保活」的开关即可停用（也可在插件页关掉 `dsh-sundry`）。开关状态存于页面 localStorage。

### 桌面快捷操作（Windows 桌面端）

在 Windows 桌面端顶部原生菜单栏「应用」「编辑」后追加「工具」菜单：

- **刷新 DSH**：只重载当前页面（`location.reload()`），不重启 Host 或整个应用。
- **重启 DSH**：结束整个 DeepSeek Harness 应用并重新打开。运行中的任务会被中断，点击后先弹确认。

重启走插件自己的 Host 路由：`GET /api/dsh-sundry/desktop?action=status` 返回本次启动随机生成的令牌，`POST ...?action=restart` 必须携带 `x-dsh-sundry-restart-key` 请求头。Host 会启动一个脱离进程的 helper，等旧 Electron 主进程退出后再拉起同一个 exe；helper 使用应用自带的 Electron Node 模式，不依赖系统 Node。纯 `dsh web` 等非桌面环境会拒绝重启。思路参考 [dsh-codex-ui](https://github.com/MichengAI/dsh-codex-ui) 的桌面菜单实现。

该功能默认开启，可在「设置 → 小插件合集」单独关闭；关闭后会移除顶部「工具」按钮，Host 路由仍可访问但状态接口会报告当前环境。

## 安装

需要 DSH 0.3.0 及以上，装完刷新页面。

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

打开「设置 → 小插件合集」，会显示合集概览：版本、功能列表（内置终端保活、桌面快捷操作）。每个功能一行，右侧有开关，可逐项开启/关闭。

## 原理

内置终端 tab 类型注册时没有 `keepMounted`。侧边栏只保留 `keepMounted === true` 的正文，否则切走即卸载 xterm，切回时 `reset + 整屏 write(snapshot)`，在 0.2.x 上会冻结约 1.4 秒。本功能在客户端启动时把该字段置为 `true`，并订阅注册表兜住注册顺序。

桌面快捷操作不依赖官方扩展点：Electron preload 把「应用」「编辑」渲染在 `[data-windows-menu]` 的 open shadow root 中，客户端监听该宿主并在其 `menubar` 末尾追加「工具」按钮。官方两个按钮及其原生菜单保持不变。

## 文件结构

```
dsh-sundry/
  client.js          Client 半：features 集合，含 terminal-keepalive 与 desktop-quick-actions
  index.js           Host 半：注册 /api/dsh-sundry/desktop 路由
  restart.js         桌面重启探测、令牌校验与 detached helper
  cordis.patch.yml   bundle patch
  locale/zh.json
  locale/en.json
  icon.svg
  assets/icon-180.png assets/icon-512.png
```

## 开发

```bash
node --check client.js
npm pack --dry-run
```

装上后 Console 应出现：

```
[dsh-sundry] terminal keepalive: built-in terminal tab keepMounted -> true
```

## 许可证

MIT
