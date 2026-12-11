# 小插件合集 · dsh-sundry

[English](README.en.md) ｜ 简体中文

> 把日常零碎的小改动收进一个 DSH bundle，目前提供内置终端保活。

## 为什么还要一个

DSH 0.2.2-rc.5 的右侧栏内置「新建终端」，其 tab 类型注册时没有带 `keepMounted`。侧边栏只保留 `keepMounted === true` 的正文，于是切换会话或切换 tab 会卸载终端，切回来重新挂载 xterm 并整屏重放快照，一次约 1.4 秒冻结。本插件把该标记补上，对齐 DSH 自己浏览器 tab 的做法。

## 功能

- 内置终端保活：把 `terminal` tab 类型的 `keepMounted` 置为 `true`，切换会话 / 侧边栏 tab 不再卸载 xterm、不再重放快照。
- 注册顺序兜底：内置类型可能晚于本插件注册，先立即修补一次，再订阅注册表跟随。
- 只动这一个标记，不改终端内容，不写宿主数据。

## 安装

需要 DSH 0.2.2 及以上，装完刷新页面。

**npm 包名**（已发布到 npm，不需要 Git）

```
dsh-sundry
```

**需要本机装过 Git**

```
https://github.com/Slammingbang/dsh-sundry
```

这种地址会被安装器当成 git 依赖，用 `git ls-remote` 解析。

**本地目录**（开发用，不需要网络）

```
D:\项目\dsh工具\dsh-sundry
```

### 安装报错对照

| 报错 | 真正原因 | 怎么办 |
| --- | --- | --- |
| `'git' 不是内部或外部命令` / `ERR_PNPM_GIT_RESOLVE_FAILED` | 填了仓库地址，本机没有 Git | 装 Git，或改用本地路径 |
| `ECONNRESET` / 连不上 github.com | 线路到 GitHub 不通 | 用本地路径，或给地址套加速前缀 |

## 它怎么工作

客户端插件在 `apply` 里取 `ctx.sidebarRightTabs`，把 `terminal` 定义的 `keepMounted` 置 `true`。内置终端类型可能晚于本插件注册，所以先立即修补一次，再 `subscribe` 注册表，类型一出现就补上；`ctx.effect` 负责卸载时退订。每个功能独立 `try/catch`，一个失败不影响其他功能。

## 限制（都是有意为之）

- 只作用于右侧栏内置终端 tab；第三方终端插件不受影响。
- 每个开过的终端 tab 会常驻内存（xterm + 输出流）。
- 内置类型若将来自己带上 `keepMounted`，本功能自动变成空操作，只打印一条 info。
- 依赖 `sidebarRightTabs` 服务；服务缺失时本功能不激活，插件其余部分不受影响。
- 首次打开终端仍会重放一次快照。

## 文件结构

```
dsh-sundry/
  client.js          Client 半：features 集合，当前含 terminal-keepalive
  index.js           Host 半：空 apply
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