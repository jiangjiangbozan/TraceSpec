<div align="center">

# TraceSpec

**本地优先的项目规范中心与 Git 活动分析工具 —— 让"代码做了什么"有据可查。**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933.svg)](https://nodejs.org/)
[![pnpm](https://img.shields.io/badge/pnpm-11.x-F9AD00.svg)](https://pnpm.io/)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey.svg)](#roadmap)

</div>

---

## 为什么需要 TraceSpec？

一个项目里散落着 `AGENTS.md`、`CLAUDE.md`、团队约定和大量提交。当你想回答这些问题时，通常需要翻遍文件系统和 Git 日志：

- 这个项目到底受哪些规范文件约束？子目录里的规范改了什么？
- 某位贡献者在指定时间范围内做了什么？增删了多少行？
- 这个提交是不是已经被合入目标分支？如果没有，是漏了、被 squash 了，还是引用过期了？
- 周报里的每一条结论，能不能点开看到原始证据？

TraceSpec 把这些问题变成**可重复、可追溯、本地完成**的分析流程。所有原始数据留在你自己的机器上，AI 只是可选能力，不参与事实判定。

## 特性

### 规范中心（阶段 1）

- 项目登记、软删除、路径失效检测与手动重新定位
- 递归发现 `AGENTS.md`，默认排除 `node_modules`/`dist` 等目录，规则可配置
- 原始字节与归一化内容双哈希，保留历史版本与原文 Diff
- 父级作用域链：查看某个目录受哪些上级规范约束
- 文件监听触发自动复核，启动时复核所有项目路径
- 详情页以结构化方式渲染 Markdown（不执行文件内容），支持编辑后写回真实文件并追加快照
- 全局返回按钮支持在规范中心、文件列表、详情、Git 分析、报告中心之间回退

### Git 确定性分析（阶段 2）

- 检测 Git 环境与仓库类型，显式指定 `local` / `remote-tracking` / `tag` 引用范围
- 贡献者邮箱别名与已确认作者名匹配，支持 `author` / `committer` 时间口径
- 按业务时区（`Asia/Shanghai`）自然日筛选提交
- 非 merge 提交统计（增删行、变更文件），merge 提交独立采集作为合入证据
- 合入状态分级：直接可达 / merge 证据 / 补丁等价候选 / 引用过期未知 / 未找到
- 每次分析生成不可变运行记录，绑定引用快照与分析配置

### 主题分析与报告（阶段 3）

- 基于 Conventional Commits 前缀的规则聚类，无需 AI
- 每个关键结论绑定可点击的证据（提交哈希、来源、原始 payload）
- 证据引用校验：不存在的提交会被拒绝，不静默生成悬空引用
- 人工标注（长期按仓库+提交）与单份报告修订分离，不污染原始数据
- Markdown / JSON 导出，报告与主题从分析运行生成

### CLI 与数据可移植（阶段 4）

- 可执行 `tracespec` CLI，提供 `analyze`、`report`、`contributor`、`backup`、`restore` 等命令
- CLI 与桌面应用通过显式 `--data-dir` / `TRACESPEC_DATA_DIR` 共享同一 SQLite 数据目录
- 一致性备份（SQLite `VACUUM INTO`）与安全恢复（默认拒绝覆盖，需 `--force`）
- 所有命令输出 JSON，便于脚本与 CI 消费

## 快速开始

### 前置要求

- Node.js >= 22
- pnpm 11.x
- Git（用于 Git 分析功能）

### 从源码运行

```bash
# 将仓库克隆到本地后进入项目目录
cd TraceSpec
pnpm install

# 启动桌面应用（会先构建 Renderer）
pnpm --filter renderer build
pnpm start
```

> Windows 上如果 Electron 下载失败，可将缓存中的 Electron zip 所在目录通过 `ELECTRON_ZIP_DIR` 传给打包命令，避免重复下载。

### 打包桌面应用

```bash
pnpm make
```

产物位于 `apps/desktop/out/make/`。Windows 生成 Squirrel 安装包，macOS 生成 ZIP，Linux 生成 RPM/DEB。

## 使用流程

1. **登记项目**：在规范中心添加项目目录，点击"扫描规范文件"。
2. **查看规范**：在文件列表中查看所有 `AGENTS.md`，进入详情查看内容、父级规范和历史版本；勾选两份文件可比较原文差异。
3. **分析 Git**：进入 Git 分析页，填写仓库路径并检测，添加贡献者，设置时间范围与目标引用，执行分析。
4. **生成报告**：在报告中心填入分析运行 ID 与标题，生成报告后查看主题与证据，导出 Markdown 或 JSON。

数据目录默认位于系统用户数据目录（Windows 为 `%APPDATA%/TraceSpec`），包含 SQLite 数据库、WAL 文件与凭据目录。

### CLI 用法

先构建 CLI，然后所有命令都需要显式指定数据目录（不接受静默回落到用户目录）：

```bash
pnpm --filter @tracespec/cli build

# 查看解析后的数据目录
node apps/cli/dist/cli.mjs data-dir --data-dir "C:/tmp/tracespec-data"

# 创建贡献者档案（返回 ID，供 analyze 使用）
node apps/cli/dist/cli.mjs contributor add --name "Alice" --data-dir "C:/tmp/tracespec-data"

# 分析 Git 仓库（时间范围为半开区间，按 Asia/Shanghai 解释）
node apps/cli/dist/cli.mjs analyze \
  --repo "C:/work/my-repo" \
  --profile "<贡献者ID>" \
  --start "2026-11-01T00:00:00+08:00" \
  --end "2026-12-01T00:00:00+08:00" \
  --target-ref "origin/main" \
  --data-dir "C:/tmp/tracespec-data"

# 生成报告并导出
node apps/cli/dist/cli.mjs report generate --run "<运行ID>" --title "十一月周报" --data-dir "C:/tmp/tracespec-data"
node apps/cli/dist/cli.mjs report list --data-dir "C:/tmp/tracespec-data"
node apps/cli/dist/cli.mjs report show --id "<报告ID>" --data-dir "C:/tmp/tracespec-data"

# 一致性备份与恢复
node apps/cli/dist/cli.mjs backup --output "C:/backup/tracespec.db" --data-dir "C:/tmp/tracespec-data"
node apps/cli/dist/cli.mjs restore --input "C:/backup/tracespec.db" --data-dir "C:/tmp/tracespec-data" --force
```

也可以用环境变量 `TRACESPEC_DATA_DIR` 代替每次输入 `--data-dir`。桌面应用与 CLI 指向同一个目录即可共享项目、分析结果与报告。

## 架构

```
┌─────────────────────────────────────────────────────────────┐
│  Renderer (Angular)                                          │
│  页面 → 服务层 → window.desktopAPI                           │
└───────────────────────┬─────────────────────────────────────┘
                        │ contextBridge 白名单
┌───────────────────────▼─────────────────────────────────────┐
│  Desktop (Electron Main)                                     │
│  IPC 入口层：Zod 校验 → Core 用例 → DTO                      │
└───────────────────────┬─────────────────────────────────────┘
                        │
┌───────────────────────▼─────────────────────────────────────┐
│  Application（用例编排 + Ports）                             │
│  项目 / AGENTS / Git / 报告 用例                             │
└───────────┬───────────────────────────────┬─────────────────┘
            │                               │
┌───────────▼───────────────┐   ┌───────────▼─────────────────┐
│ Domain                    │   │ Adapters (Node)             │
│ 纯类型 + 纯函数           │   │ SQLite / Git spawn / fs /   │
│ 不依赖 Node/Electron/DOM  │   │ chokidar / 时钟 / UUID      │
└───────────────────────────┘   └─────────────────────────────┘
```

关键约束：

- `domain` 只含纯函数与类型；`application` 只依赖 Ports；适配层实现外部能力。
- 时间统一按 `Asia/Shanghai` 格式化并写入，不依赖运行环境时区。
- 数据筛选与聚合下推数据库；唯一性交给数据库约束；结构变更走版本化迁移。
- Renderer 不接触 Node 能力，所有请求经白名单 IPC。
- 所有用户可见文案使用 i18n 键，目前提供简体中文。

## 开发

```bash
# 全量单测（含临时 fixture 仓库上的 Git 采集集成测试）
pnpm test

# 构建 Renderer + 桌面类型检查
pnpm build

# 全工作区类型检查
pnpm typecheck

# 启动桌面应用
pnpm start

# 构建 CLI
pnpm --filter @tracespec/cli build
```

项目结构：

```
apps/
  desktop/    Electron 主进程、Preload 白名单、IPC 路由
  renderer/   Angular 页面（规范中心 / Git 分析 / 报告中心）
  cli/        CLI 命令与 esbuild 打包产物
packages/
  domain/         纯领域模型与算法
  application/    用例编排与 Ports
  adapters-node/  SQLite / Git / 文件系统 / 监听适配器
  contracts/      Zod DTO 与共享契约
  reporting/      报告包（预留）
```

## 路线图

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| 1 | 规范中心：项目登记、AGENTS 扫描、双哈希快照、原文 Diff、作用域链、文件监听 | 已完成 |
| 2 | Git 确定性分析：仓库登记、身份别名、时间/引用范围、合入状态、不可变运行 | 已完成 |
| 3 | 主题分析与报告：规则聚类、证据校验、人工修订、Markdown/JSON 导出 | 已完成 |
| 4 | CLI 命令、显式共享数据目录、一致性备份恢复 | 已完成 |
| 5 | 远程 AI Provider、多语言、macOS/Linux 端到端验证、便携版 Git | 规划中 |

详细设计与限制见 [TraceSpec-技术设计文档.md](TraceSpec-技术设计文档.md)。

## 当前限制

以下能力尚未实现，明确列出以避免误用：

- patch-id 未计算，补丁等价组恒为 0；squash/rebase 的提交映射未实现。
- 远程引用的 `lastFetchAt` 未从 Git 获取，过期引用判定可能返回 `unknown`。
- 本地/远程 AI 归类与摘要未启用（设计上默认关闭）。
- 文件移动候选与项目移动的候选发现仅建立表结构，未实现算法。
- 历史报告对比与人工修订 UI 未接入（领域与仓储已支持）。
- macOS / Linux 未做端到端验证。

## 许可证

[MIT](LICENSE) © TraceSpec contributors
