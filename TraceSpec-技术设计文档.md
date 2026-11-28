# TraceSpec 技术设计文档

> 版本：0.3  
> 日期：2026-11-27  
> 状态：讨论稿（评审意见已全部处理，三项决策已确认，可进入实施）  
> 依据：  
> 1. 《项目规范与 Git 开发活动分析工具-产品说明与技术方案》  
> 2. 需求方 8+4 项确认结论  
> 3. 《TraceSpec 0.1 全面评审与修订建议》  
> 产品形态：Local-first 桌面应用（Windows 先行，后续 macOS / Linux）+ 独立 npm CLI 包

---

## 0. 文档说明

### 0.1 本版相对 0.1 的修订摘要

| # | 修订项 | 来源 | 处理 |
|---|---|---|---|
| 1 | Core 拆为 Domain / Application / Adapters-node，明确依赖方向 | P0-01 | 采纳 |
| 2 | CLI 数据目录改为用户数据目录优先 | P0-02 | 采纳（需求方确认方案 A） |
| 3 | 新增不可变 `analysis_runs`，报告绑定完整运行快照 | P0-03 | 采纳 |
| 4 | 明确 Git ref 采集白名单/黑名单，拆三类数据 | P0-04 | 采纳 |
| 5 | patch-id 降级为「补丁等价候选」，不再等同独立工作量 | P0-05 | 采纳 |
| 6 | 项目移动改为授权范围内候选发现 + 用户确认 | P0-06 | 采纳 |
| 7 | 项目↔仓库改为多对多关联表 | P0-07 | 采纳 |
| 8 | 新增 AGENTS 作用域与继承链模型 | P0-08 | 采纳 |
| 9 | 区分 workspace_root / project_root / repository_root / scan_scope | P1-01 | 采纳 |
| 10 | 快照同时保留 raw / normalized 双 hash | P1-02 | 采纳 |
| 11 | 移动检测与内容去重拆分，避免复制误判为移动 | P1-03 | 采纳 |
| 12 | watcher 生命周期与资源策略 | P1-04 | 采纳 |
| 13 | SQLite 单写者、写队列、备份 API、禁用网络盘 | P1-05 | 采纳 |
| 14 | 外键 ON DELETE、索引、migration 策略补强 | P1-06 | 采纳 |
| 15 | `report_corrections` 拆为长期标注与报告级覆盖 | P1-07 | 采纳 |
| 16 | 新增 `report_evidences` 持久化表 | P1-08 | 采纳 |
| 17 | 固定增删行统计口径与机器可读采集 | P1-09 | 采纳 |
| 18 | Author / Committer 双口径与原始时区 | P1-10 | 采纳 |
| 19 | 分支归属拆为可达 / 独有 / 候选 / 合并证据 | P1-11 | 采纳 |
| 20 | 合入状态扩展为 6 级 | P1-12 | 采纳 |
| 21 | AI 输入分级与提示词版本化 | P1-13 | 采纳 |
| 22 | AGENTS 内容按不可信输入处理 | P1-14 | 采纳 |
| 23 | portable 凭据加密具体化（Argon2id/scrypt） | P1-15 | 采纳 |
| 24 | 新增诊断、崩溃恢复与数据修复章节 | P1-16 | 采纳 |
| 25 | 技术栈锁定：Angular 支持版本、better-sqlite3、Zod、pnpm | 评审 §6 | 采纳 |
| 26 | 新增 V1 验收标准 | 评审 §11 | 采纳 |

### 0.2 本版新增确认（三项，全部完成）

| # | 决策 | 确认结果 | 影响 |
|---|---|---|---|
| 1 | CLI 数据目录口径（评审 P0-02） | **采用方案 A**：`--data-dir` > `TRACESPEC_DATA_DIR` > OS 用户数据目录 | 撤销原第 10 项「同目录 `data/`」决策；仅显式 `--data-dir` 时指向便携目录 |
| 2 | CLI 发布策略 | **公开发布**到公共 npm registry | 阶段 0 起即按可发布包标准设计：语义化版本、最小化依赖、无本地绝对路径、清理测试夹具 |
| 3 | V1 UI 仓库范围 | **UI 先单仓库分析，schema 从第一天支持多仓库** | 分析向导与报告详情 V1 只呈现单仓库；`analysis_runs` / `project_repositories` 支持多仓库，为阶段 3 汇总留接口 |

至此评审意见与后续确认全部关闭，无阻塞项。

---

## 1. 背景、目标与已确认决策

### 1.1 产品定位

> 一个 Local-first 的开发者工程信息管理工具，用于追踪多个项目的 AI 编码规范，分析 Git 代码变更和开发活动，并将分散的工程信息沉淀为可查询、可核查、可复用的本地知识资产。

V1 仍只做两个闭环：

- **规范中心**：项目登记 → 发现规范文件 → 追踪变化 → 比较差异 → 识别作用范围与规则差异。
- **Git 分析**：选择仓库/身份/时间范围 → 确定性采集 → 主题整理 → 合入证据 → 人工校对 → 导出报告。

不扩张为 IDE、代码托管平台、Agent 平台或团队协作系统。

### 1.2 两个模块的关系

共享：项目与仓库登记、本地数据目录与 SQLite、任务执行/进度/取消/错误处理、报告导出/备份/设置、AI Provider 抽象（提示词独立）。

不共享：AGENTS 扫描/规则提取/文件版本模型；Git 采集/图关系分析/报告统计模型。

坚持「薄共享、厚独立」。

### 1.3 技术壁垒

- **可靠性**：路径会变、事件会丢 → UUID + 路径历史 + 快照 + 启动复核。
- **可信度**：Git 拓扑复杂 → 证据分级 + 不可变运行快照 + 不确定状态优先。

### 1.4 已确认决策清单

| # | 决策 |
|---|---|
| 1 | Windows 先行，后续 macOS / Linux |
| 2 | V1 依赖用户本机 Git，后续内置便携版 Git |
| 3 | AI 默认本地（Ollama），后续多 Provider（DeepSeek / 阿里云 / 字节 / 国内外兼容） |
| 4 | V1 中文，后续多语言 |
| 5 | V1 不支持 worktree / submodule / bare repo |
| 6 | 删除项目登记时保留历史报告与分析数据 |
| 7 | 允许 portable 模式 |
| 8 | 预留 CLI 生成报告能力 |
| 9 | CLI 作为独立 npm 包单独安装 |
| 10 | CLI 数据目录：**方案 A**——`--data-dir` > `TRACESPEC_DATA_DIR` > OS 用户数据目录（见 0.2） |
| 11 | portable 凭据降级为加密本地文件，用户自担风险 |
| 12 | 历史报告保留删除时的路径快照 |

### 1.5 产品边界澄清

| 问题 | V1 决策 |
|---|---|
| 项目是否等于 Git 仓库 | 否，项目目录与 Git 仓库分离建模，多对多关联 |
| 单报告是否跨多仓库 | schema 支持多仓库；UI 先单仓库，尽早补多仓库汇总 |
| 退出后是否继续监听 | 否，仅应用运行时；后续托盘常驻可选 |
| 项目移动后发现方式 | 仅在授权 workspace roots 内发现候选，用户确认；不全盘扫描 |
| 是否只管 AGENTS.md | V1 只扫描 `AGENTS.md`/`agents.md`；内部支持自定义文件名规则 |
| AI 是否自动运行 | 默认关闭，用户在具体任务中主动启用 |
| 历史快照保留 | 默认保留最近 N 版本 + 按月归档，可切无限保留 |

### 1.6 V1 范围边界

**包含**：项目登记（软删除 + 路径历史）、AGENTS 发现/索引/双 hash 快照/作用域链/原文 Diff/两两比较、文件监听 + 启动复核、Git 确定性采集（显式 ref 范围）、身份匹配、patch-id 等价候选、分支可达性与合入证据、不可变分析运行快照、Markdown 报告导出、本地 AI 可选。

**不包含**：AI 自动生成主题总结作为默认路径（阶段 3 才启用）、团队协作/云同步、自动修改项目文件、worktree/submodule/bare repo、平台 MR API、多语言界面、便携版 Git、远程 AI Provider、Tauri 迁移、全盘项目移动扫描、V1 UI 多仓库汇总（schema 已支持）。

---

## 2. 关键假设

1. 单用户、单机、无云同步；用户即开发者本人。
2. 用户已安装 Git；V1 通过 PATH 或自定义路径定位。
3. 默认只读边界：不写项目文件、不改 Git 历史；`fetch` 为用户显式授权例外。
4. AI 可选默认关闭；确定性结果不得依赖 AI。
5. V1 的 AGENTS 文件仅指 `AGENTS.md` / `agents.md`。
6. 项目 ID 为 UUID，路径为可变属性且保留历史。
7. 应用数据不放在网络文件系统（OneDrive / NAS / 共享盘）的活动目录中。

---

## 3. 总体架构

### 3.1 最重要的架构约束

> Core 不等于「一堆纯 TypeScript 文件」。必须拆成 **Domain（纯领域）+ Application（用例编排 + Ports）**，Node 实现放在 **Adapters-node**。Electron Main 与 CLI 都是 Composition Root，负责装配依赖。

原因：0.1 版一边声称 Core 纯 TS，一边让 Core 直接依赖 fs / chokidar / SQLite / 凭据库，实际会退化为「包含全部基础设施的 Node 服务包」，GUI 与 CLI 都会直接 import Node 实现，纯逻辑无法独立测试。

### 3.2 修订版架构

```mermaid
flowchart TB
    subgraph 表现层
        GUI["Angular Renderer<br/>页面 / Signals"]
        CLI["CLI 命令接口<br/>独立 npm 包"]
    end

    subgraph 宿主层["Composition Roots"]
        MAIN["Electron Main<br/>生命周期 / 窗口 / IPC"]
        PRE["Preload<br/>typed IPC 白名单"]
        CLIROOT["CLI Adapter<br/>参数解析 / 进度输出"]
    end

    subgraph业务层["Application Layer"]
        UC["ProjectUseCases / AgentUseCases / GitUseCases<br/>ReportUseCases / BackupUseCases / TaskUseCases"]
        PORTS["Ports 接口<br/>Repo / FS / Git / Watch / Credential / AI / Clock"]
    end

    subgraph领域层["Domain Layer（纯函数，无 Node / Electron / DOM）"]
        DM["Project / AgentFile / Commit / RefSnapshot<br/>Evidence / AnalysisRun / Report / Rule"]
        PF["identity / time / stats / patch grouping / reachability"]
    end

    subgraph适配层["Node Adapters"]
        AD["FileSystem / chokidar / Git spawn / SQLite<br/>CredentialStore / Ollama / Export"]
    end

    GUI --> PRE --> MAIN --> UC
    CLI --> CLIROOT --> UC
    UC --> PORTS
    UC --> DM
    DM --> PF
    AD -. implements .-> PORTS
    MAIN --> AD
    CLIROOT --> AD
```

依赖规则：

- `domain` 不得导入 Node / Electron / Angular / SQLite。
- `application` 只依赖 `domain` 与 Ports 接口。
- `adapters-node` 实现 Ports，不含业务规则。
- 业务用例不得 `new Database()`、不得 `spawn('git')`、不得直接读文件。

### 3.3 包结构（pnpm workspace）

```text
tracespec/                          # pnpm workspace 根（pnpm init 生成）
  apps/
    desktop/                        # create-electron-app --template=vite --typescript 生成
      forge.config.mts              # Forge 官方配置：makers + Vite 三入口 + Fuses 安全策略
      src/main.ts                   # Electron 主进程 + Composition Root
      src/preload.ts                # contextBridge 白名单 API（官方模板为空，待实现）
      src/renderer.ts              # Forge 自带渲染入口（V1 实际加载 Angular 构建产物）
      vite.{main,preload,renderer}.config.mts
    renderer/                       # ng new 生成（Angular 20，CLI 官方脚手架）
      src/app/                      # Angular 页面与组件
    cli/                            # pnpm init 生成，@tracespec/cli 公开发布包
      src/commands/                 # 命令入口
  packages/
    contracts/                      # DTO、IPC 契约、Zod schema
    domain/                         # 纯领域对象与纯函数
    application/                    # 用例编排、Ports 接口
    adapters-node/                  # fs、Git spawn、SQLite、watcher、凭据、Ollama
    reporting/                      # Markdown / JSON 输出格式
  test/
    fixtures/                       # merge / cherry-pick / rebase / squash 测试仓库
  docs/
```

> 初始化方式（2026-11-27 实际执行）：根目录 `pnpm init`；`pnpm-workspace.yaml` 由 pnpm 官方格式手写（无 CLI 生成器）；Angular 用 `npx @angular/cli@20.3.43 new renderer`；Electron 用 `npx create-electron-app@latest --template=vite --typescript`；各核心包用 `pnpm init` + `tsc --init`。Angular 20 是因为当前 Node 22.13.1 不满足 Angular 22 所需的 22.22.3+，仍处官方支持窗口内。

### 3.4 技术栈锁定

| 技术 | 决策 | 要点 |
|---|---|---|
| Electron | 保留 | 使用当前受支持版本；`nodeIntegration:false`, `contextIsolation:true`, `sandbox:true`, 严格 CSP；不加载不可信远程页面；限制 `shell.openExternal` / 导航 / 新窗口；及时升级 |
| Angular | 保留 | 锁定官方支持窗口内的版本，不从已 EOL 版本起步；Standalone + Signals + 严格 TS；IPC DTO 用 Zod 运行时校验 |
| TypeScript / Node | 统一 | pnpm workspace；CLI 可依赖系统 Node，Desktop 以 Electron 捆绑的 Node 版本为准 |
| SQLite | `better-sqlite3` 优先 | native addon 需针对 Electron ABI 重建 + ASAR unpack；大查询放 Worker Thread 或独立数据进程；评估 `sqlite3`/WASM 备选 |
| Chokidar | 保留 | 仅监听授权范围；排除目录；`awaitWriteFinish`；网络盘 polling 策略；启动/手动复核；watcher 断开恢复 |
| Git | CLI + spawn | `spawn(exe, args, {shell:false})`；参数数组；明确 cwd；超时/取消/最大输出/流式解析；禁交互密码提示；记录版本与退出码；覆盖中文路径与 NUL 分隔测试 |
| AI | 可选 | Ollama V1；未检测到时核心功能正常；不自动下载模型；提示词与输出 schema 版本化；Zod 验证输出；失败回退规则聚类 + 人工编辑；OpenAI-compatible 不保证全厂商一致，后续逐个能力探测 |

---

## 4. 关键接口定义

### 4.1 DataLocationResolver（已确认方案 A）

```ts
export type DataMode = 'installed' | 'portable' | 'cli';

export interface DataLocation {
  root: string;
  database: string;
  snapshots: string;
  reports: string;
  config: string;
  credentials: string;
  mode: DataMode;
}

export interface DataLocationResolver {
  resolve(opts?: { cliDataDir?: string; envDataDir?: string }): DataLocation;
}
```

优先级（建议稿）：

1. 命令行 `--data-dir`
2. 环境变量 `TRACESPEC_DATA_DIR`
3. OS 用户数据目录（与 GUI installed 模式一致）

GUI：

- installed：`app.getPath('userData')`
- portable：仅在明确 portable 发行包中把 `data/` 放在可写应用目录旁

CLI：默认用户数据目录；显式 `--data-dir` 可指向 GUI 数据或便携目录；**绝不把 npm 包安装目录作为默认持久化目录**（已确认方案 A）。CLI 公开发布到公共 registry，因此不得包含任何开发机绝对路径、测试凭据或私有配置。

GUI/CLI 共用数据库时：schema version 检查；CLI 不得用旧版本迁移降级新库；处理应用升级中的并发；长操作不持有写锁；UI 与 CLI 都显示当前数据目录。

### 4.2 GitLocator / GitExecutor

```ts
export interface GitExecutable { path: string; version: string; source: 'system' | 'bundled' | 'custom'; }
export interface GitLocator { resolve(): Promise<GitExecutable>; }
export interface GitRunOptions {
  cwd: string; args: string[]; timeoutMs?: number;
  maxOutputBytes?: number; signal?: AbortSignal;
}
export interface GitRunResult {
  stdout: string; stderr: string; exitCode: number; command: string;
}
export interface GitExecutor { run(o: GitRunOptions): Promise<GitRunResult>; }
```

V1 实现 `SystemGitLocator`；后续 `BundledGitLocator` 切换时业务代码零改动。不支持仓库类型返回明确提示。

### 4.3 TaskRunner

```ts
export interface TaskProgress { taskId: string; phase: string; completed: number; total: number; message?: string; }
export interface TaskHandle<T> {
  id: string; result: Promise<T>; cancel(): Promise<void>;
  onProgress(cb: (p: TaskProgress) => void): () => void;
}
export interface TaskRunner {
  run<T>(name: string, fn: (signal: AbortSignal) => Promise<T>): TaskHandle<T>;
}
```

### 4.4 AIProvider

```ts
export interface AIProviderConfig {
  id: string;
  type: 'ollama' | 'openai-compatible';
  baseUrl: string; model: string; apiKey?: string;
  maxTokens?: number;
  promptVersion: string;
}
export interface AIResult {
  text: string;
  evidenceRefs: string[];          // 必须是本次输入中提供的 Evidence ID
  usage?: { promptTokens: number; completionTokens: number };
}
export interface AIProvider {
  probe(): Promise<CapabilityReport>;   // 后续多 Provider 必须能力探测
  summarize(input: StructuredAnalysisInput): Promise<AIResult>;
  classifyRules?(input: RuleInput): Promise<AIResult>;
}
```

AI 输入分级：

1. 默认：提交说明、文件路径、统计数据、可稳定提取的符号名
2. 本地 AI：用户可选 Diff 摘要或完整 Diff
3. 远程 AI：先预览数据范围，默认不发送完整 Diff
4. 每项结果保存数据摘要、模型、提示词版本、证据引用

### 4.5 Evidence（一等类型 + 持久化）

```ts
export type EvidenceKind = 'commit' | 'file' | 'line' | 'ref' | 'merge' | 'patch' | 'rule_result';
export type ClaimStatus = 'verified' | 'inferred' | 'unavailable';
export type EvidenceOrigin = 'fact' | 'rule' | 'ai' | 'user';

export interface Evidence {
  id: string;
  kind: EvidenceKind;
  origin: EvidenceOrigin;
  claimStatus: ClaimStatus;
  confidence?: 'high' | 'low';
  repoId?: string; commitHash?: string; refSnapshotId?: string;
  path?: string; lineStart?: number; lineEnd?: number;
  collectedAt: string;
  payload?: Record<string, unknown>;
}
```

强制约束：报告每条结论、每段 AI 描述必须关联 Evidence；AI 的 `evidenceRefs` 由程序校验，只允许引用本次提供给模型的 ID；来源为 `ai` 的结论始终保留 `AI-derived` 标识与用户校对入口。

### 4.6 Ports（节选）

```ts
export interface RepositoryPort { /* CRUD + transaction + migration version */ }
export interface FileSystemPort {
  scan(root: string, opts: ScanOptions): AsyncIterable<FileRecord>;
  read(path: string): Promise<Buffer>;
  hash(path: string): Promise<{ raw: string; normalized: string; encoding: string; bom: boolean; newline: string }>;
}
export interface WatchPort { watch(paths: string[], opts: WatchOptions): Promise<() => void>; }
export interface GitPort { run(o: GitRunOptions): Promise<GitRunResult>; }
export interface CredentialPort {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;   // portable 下可能抛 Unsupported
}
```

### 4.7 Preload API

```ts
interface DesktopAPI {
  version: string;
  project: { selectDirectory(); add(path); relocate(id, path); softDelete(id); list(); findCandidates(id); };
  agents: { scan(projectId); list(); read(fileId); compare(fileIds); scopeChain(fileId); onChanged(cb); };
  git: { inspect(repoId); analyze(options); cancel(taskId); fetchRefs(repoId); };
  report: { list(); get(id); saveOverride(id, data); annotate(repoId, hash, data); exportMarkdown(id); };
  settings: { get(); update(); getLastFetch(repoId); getDataLocation(); };
  tasks: { onProgress(cb); onEvent(cb); };
  backup: { export(); restore(path); integrityCheck(); };
  diagnostics: { doctor(); logs(); };
}
```

---

## 5. 数据模型（SQLite DDL 草案 v0.2）

启用 `PRAGMA foreign_keys = ON`、`journal_mode = WAL`、`busy_timeout`。所有写入走短事务；不得在事务中执行 Git 命令或 AI 请求。

### 5.1 项目与仓库（多对多）

```sql
CREATE TABLE projects (
  id TEXT PRIMARY KEY,                 -- UUID
  name TEXT NOT NULL,
  root_path TEXT NOT NULL,
  note TEXT, tags TEXT,
  status TEXT DEFAULT 'active',        -- active | path_missing | deleted
  deleted_at TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE project_path_history (
  id TEXT PRIMARY KEY, project_id TEXT REFERENCES projects(id),
  path TEXT NOT NULL, detected_at TEXT NOT NULL,
  reason TEXT, confirmed INTEGER DEFAULT 0
);
CREATE TABLE workspace_roots (
  id TEXT PRIMARY KEY, path TEXT NOT NULL,
  fs_case_sensitive INTEGER,           -- 实测文件系统，不按 OS 名称推断
  authorized_at TEXT NOT NULL, enabled INTEGER DEFAULT 1
);
CREATE TABLE repositories (
  id TEXT PRIMARY KEY,
  canonical_git_dir TEXT NOT NULL,
  worktree_root TEXT NOT NULL,
  remote_fingerprint TEXT,
  repo_type TEXT DEFAULT 'normal',     -- normal | worktree | submodule | bare
  supported INTEGER DEFAULT 1,
  git_version TEXT, last_checked_at TEXT
);
CREATE TABLE project_repositories (
  project_id TEXT REFERENCES projects(id),
  repository_id TEXT REFERENCES repositories(id),
  relation_type TEXT,                  -- root | ancestor | nested | selected_scope
  path_scope TEXT, is_primary INTEGER DEFAULT 0,
  PRIMARY KEY (project_id, repository_id)
);
```

### 5.2 AGENTS 文件与作用域

```sql
CREATE TABLE agent_files (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id),
  path TEXT NOT NULL, rel_path TEXT NOT NULL, file_name TEXT NOT NULL,
  raw_sha256 TEXT NOT NULL, normalized_sha256 TEXT NOT NULL,
  encoding TEXT, bom INTEGER, newline_style TEXT,
  size_bytes INTEGER, level TEXT, scope_root TEXT,
  exists INTEGER DEFAULT 1, excluded INTEGER DEFAULT 0,
  last_scan_at TEXT, created_at TEXT, updated_at TEXT,
  UNIQUE(project_id, path)
);
CREATE TABLE agent_snapshots (
  id TEXT PRIMARY KEY,
  normalized_sha256 TEXT NOT NULL UNIQUE,  -- 内容去重
  raw_sha256 TEXT NOT NULL,
  content TEXT, content_compressed BLOB,
  encoding TEXT, bom INTEGER, newline_style TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE agent_file_versions (
  id TEXT PRIMARY KEY,
  file_id TEXT REFERENCES agent_files(id),
  snapshot_id TEXT REFERENCES agent_snapshots(id),
  captured_at TEXT NOT NULL,
  UNIQUE(file_id, snapshot_id)
);
CREATE TABLE agent_scope_relationships (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id),
  parent_file_id TEXT REFERENCES agent_files(id),
  child_file_id TEXT REFERENCES agent_files(id),
  scope_path TEXT, relation TEXT,          -- parent | child
  confidence TEXT
);
CREATE TABLE agent_scan_runs (
  id TEXT PRIMARY KEY, project_id TEXT REFERENCES projects(id),
  kind TEXT, started_at TEXT, finished_at TEXT,
  status TEXT, stats TEXT, errors TEXT
);
CREATE TABLE agent_file_events (
  id TEXT PRIMARY KEY, project_id TEXT REFERENCES projects(id),
  kind TEXT, path TEXT, old_path TEXT, new_path TEXT,
  confidence TEXT, disambiguated INTEGER DEFAULT 0,
  detected_at TEXT, confirmed INTEGER DEFAULT 0
);
```

### 5.3 Git 采集与分析（不可变运行快照）

```sql
CREATE TABLE contributor_profiles (
  id TEXT PRIMARY KEY, display_name TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE contributor_aliases (
  id TEXT PRIMARY KEY, profile_id TEXT REFERENCES contributor_profiles(id),
  kind TEXT, value TEXT NOT NULL, confirmed INTEGER DEFAULT 0
);
CREATE TABLE contributor_match_decisions (
  id TEXT PRIMARY KEY, commit_id TEXT, profile_id TEXT,
  rule TEXT, confidence TEXT, decided_at TEXT
);
CREATE TABLE git_collection_runs (
  id TEXT PRIMARY KEY, repository_id TEXT REFERENCES repositories(id),
  git_version TEXT, ref_scope_json TEXT NOT NULL,
  params_json TEXT, started_at TEXT, finished_at TEXT,
  status TEXT, stats TEXT, errors TEXT
);
CREATE TABLE git_ref_snapshot_sets (
  id TEXT PRIMARY KEY, collection_run_id TEXT REFERENCES git_collection_runs(id),
  captured_at TEXT, note TEXT
);
CREATE TABLE git_ref_snapshots (
  id TEXT PRIMARY KEY, set_id TEXT REFERENCES git_ref_snapshot_sets(id),
  ref_name TEXT NOT NULL, ref_type TEXT,   -- local | remote_tracking | tag
  target_hash TEXT NOT NULL, last_fetch_at TEXT
);
CREATE TABLE git_commits (
  id TEXT PRIMARY KEY,                     -- repoId + fullHash
  repo_id TEXT REFERENCES repositories(id),
  collection_run_id TEXT REFERENCES git_collection_runs(id),
  full_hash TEXT NOT NULL, short_hash TEXT NOT NULL,
  author_name_raw TEXT, author_email_raw TEXT, author_date_raw TEXT, author_tz_raw TEXT,
  committer_name_raw TEXT, committer_email_raw TEXT, committer_date_raw TEXT, committer_tz_raw TEXT,
  message TEXT, parents TEXT, is_merge INTEGER DEFAULT 0,
  additions INTEGER DEFAULT 0, deletions INTEGER DEFAULT 0,
  file_count INTEGER DEFAULT 0, binary_files INTEGER DEFAULT 0,
  patch_id TEXT,
  UNIQUE(repo_id, full_hash)
);
CREATE INDEX idx_commits_author ON git_commits(author_email_raw, author_date_raw);
CREATE INDEX idx_commits_patch ON git_commits(patch_id);
CREATE TABLE git_commit_files (
  id TEXT PRIMARY KEY, commit_id TEXT REFERENCES git_commits(id),
  path TEXT NOT NULL, additions INTEGER, deletions INTEGER,
  is_binary INTEGER DEFAULT 0, status TEXT
);
CREATE INDEX idx_commit_files_commit ON git_commit_files(commit_id);
CREATE TABLE git_commit_ref_memberships (
  commit_id TEXT REFERENCES git_commits(id),
  ref_snapshot_id TEXT REFERENCES git_ref_snapshots(id),
  reachable INTEGER, is_exclusive INTEGER,
  PRIMARY KEY (commit_id, ref_snapshot_id)
);
CREATE TABLE git_patch_equivalence_groups (
  id TEXT PRIMARY KEY, collection_run_id TEXT, patch_id TEXT NOT NULL,
  weak_signal_json TEXT,                   -- 路径集合 + hunk 数
  classification TEXT DEFAULT 'candidate', -- candidate | confirmed_duplicate | rejected
  confirmed_by TEXT, confirmed_at TEXT
);
CREATE TABLE git_merge_evidence (
  id TEXT PRIMARY KEY, collection_run_id TEXT,
  merge_commit_hash TEXT NOT NULL, repo_id TEXT,
  merge_author_email TEXT,                 -- 允许非目标作者
  parents TEXT, target_ref TEXT, source_ref_candidate TEXT,
  conflict_resolution_flag INTEGER DEFAULT 0,
  collected_at TEXT
);
CREATE TABLE analysis_runs (
  id TEXT PRIMARY KEY,
  scope_json TEXT NOT NULL,                -- 项目/仓库/身份/时间/时区/ref 范围
  ref_snapshot_set_ids TEXT NOT NULL,
  contributor_snapshot TEXT NOT NULL,
  date_mode TEXT NOT NULL,                 -- author | committer
  timezone TEXT NOT NULL,
  date_start TEXT NOT NULL, date_end_exclusive TEXT NOT NULL,
  git_version TEXT, collector_version TEXT, analyzer_version TEXT,
  identity_rule_version TEXT,
  ai_used INTEGER DEFAULT 0, ai_provider_id TEXT, ai_model TEXT, ai_prompt_version TEXT,
  status TEXT, started_at TEXT, finished_at TEXT
);
CREATE TABLE analysis_run_commits (
  run_id TEXT REFERENCES analysis_runs(id),
  commit_id TEXT REFERENCES git_commits(id),
  role TEXT,                               -- contribution | graph | integration
  PRIMARY KEY (run_id, commit_id, role)
);
```

### 5.4 报告与证据

```sql
CREATE TABLE analysis_reports (
  id TEXT PRIMARY KEY,
  analysis_run_id TEXT REFERENCES analysis_runs(id),
  title TEXT NOT NULL,
  body_md TEXT, body_json TEXT,
  path_snapshots_json TEXT,                -- 跨项目：路径快照列表
  status TEXT DEFAULT 'draft',             -- draft | confirmed | superseded
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE report_evidences (
  id TEXT PRIMARY KEY,
  analysis_run_id TEXT REFERENCES analysis_runs(id),
  report_id TEXT REFERENCES analysis_reports(id),
  kind TEXT NOT NULL, origin TEXT NOT NULL, claim_status TEXT NOT NULL,
  confidence TEXT, source_id TEXT,
  repo_id TEXT, commit_hash TEXT, ref_snapshot_id TEXT,
  file_path TEXT, line_start INTEGER, line_end INTEGER,
  collected_at TEXT, payload_json TEXT
);
CREATE INDEX idx_evidence_report ON report_evidences(report_id);
CREATE TABLE report_themes (
  id TEXT PRIMARY KEY, report_id TEXT REFERENCES analysis_reports(id),
  title TEXT, summary TEXT, commit_ids TEXT,
  merge_status TEXT, evidence_ids TEXT, source TEXT  -- rule | ai | user
);
CREATE TABLE commit_annotations (             -- 长期人工标注
  id TEXT PRIMARY KEY, repo_id TEXT, commit_hash TEXT,
  field TEXT, value TEXT, updated_at TEXT,
  UNIQUE(repo_id, commit_hash, field)
);
CREATE TABLE report_overrides (               -- 单份报告修订
  id TEXT PRIMARY KEY, report_id TEXT REFERENCES analysis_reports(id),
  target_type TEXT, target_id TEXT, field TEXT, value TEXT,
  UNIQUE(report_id, target_type, target_id, field)
);
CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
```

### 5.5 删除与迁移策略

| 实体 | 行为 |
|---|---|
| `projects` | 软删除 `status='deleted'`，保留 UUID、名称、路径历史 |
| `repositories` / `agent_files` | 跟随项目软删除 |
| `git_commits` / `analysis_runs` / `analysis_reports` | 永久保留 |
| `agent_snapshots` | 保留；提供独立「清除快照」操作 |
| 外键 | 历史数据 `ON DELETE RESTRICT`；派生索引 `ON DELETE CASCADE` |
| migration | 版本化、可重复测试；失败时自动备份旧库；不依赖完整 ALTER TABLE |

旧报告默认不可被重新计算覆盖；规则变更后生成新报告版本，或用户显式选择「基于当前数据重新分析」。

---

## 6. 关键设计细节

### 6.1 路径、大小写与换行

- 区分四种路径：`workspace_root`（授权扫描根）、`project_root`（登记边界）、`repository_root`（Git 根）、`scan_scope`（项目内相对扫描集合）。扫描不得穿越项目根或跟随 symlink 跳出授权范围。
- 快照同时保存 `raw_sha256`（原始字节）与 `normalized_sha256`（统一编码/换行后）。记录 `encoding` / `bom` / `newline_style`。
- Diff 默认忽略纯换行差异，可切换到原始文件变化视图。
- 文件系统大小写敏感度以实测结果存储，不按 OS 名称推断；同目录多大小写变体提示选择主文件。

### 6.2 文件监听

- V1 仅运行时监听；添加项目先全量扫描再启动 watcher。
- 大项目可关闭实时监听，仅启动时扫描；项目根重叠时复用 watcher 或合并扫描计划。
- 排除 `.git` / `node_modules` / `vendor` / `dist` / `build` / 缓存，保留用户自定义规则。
- 事件只生成待复核任务；提供「立即重新扫描」与「监听状态」入口。
- 项目移动：原路径失效 → `path_missing` → 在授权 workspace roots 内用 `.git` common dir、remote、HEAD、文件清单生成候选匹配分 → 展示候选与依据 → 用户确认后更新路径并记录历史 → 无候选时手动重新定位。UI 表述为「发现可能移动的项目」，不是「自动定位」。
- AGENTS 移动/复制判定：唯一候选高置信；一对多标记歧义；无法区分时不合并文件身份。

### 6.3 Git 分析引擎

**三类数据分开采集**：

| 类别 | 目的 | 范围 |
|---|---|---|
| 提交图数据 | 判断祖先关系 | 可含非目标作者提交 |
| 贡献提交数据 | 统计目标开发者 | 按身份/时间口径筛选的非 merge commit |
| 集成证据数据 | 证明合入 | merge commit、目标主线引用；**不要求 merge 作者是目标用户** |

**V1 ref 范围**：

- `refs/heads/*` 纳入
- `refs/remotes/*` 可选纳入，展示最后 fetch 时间，不自动 fetch
- `refs/tags/*` 默认不参与贡献集合，可作发布锚点
- `refs/stash`、`notes`、`replace`、`bisect` 默认排除
- detached HEAD 单独选项
- 报告写明实际采集的 ref 名称与对象 ID，不能只写「全部分支」

**增删行口径**：非 merge commit 相对唯一 parent；root commit 相对空树；merge 单独列集成证据，`git diff --cc` 非空标记冲突解决痕迹；binary 只计文件数不伪造行数；固定 rename 检测与 diff 算法、禁外部 diff/textconv、固定空白处理；revert 作为真实变更单独统计；同一 commit 多分支只算一次。采集用机器可读输出与 NUL 分隔。

**统计字段**（不再使用「独立改动数」）：

- 原始提交数；补丁等价组数；等价副本数；疑似重复组数（需人工确认）；用户确认重复副本数；功能主题数（不由 patch-id 推导）
- patch-id 作为一条 Evidence，不是最终业务结论；报告用语「检测到 N 组补丁等价提交」「独立需求数量无法仅凭 patch-id 自动证明」

**分支归属字段**：`reachable_refs`（事实）、`exclusive_refs`（相对主线独有，确定性）、`source_branch_candidates`（推断）、`merge_evidence`；默认不提供 `original_branch`。

**合入状态 6 级**：

| 状态 | 依据 |
|---|---|
| Directly reachable | 目标 ref 可达该 hash |
| Merge commit evidence | 功能分支父链进入目标主线 |
| Patch-equivalent candidate | 主线存在相同 patch-id 提交 |
| Squash/combined candidate | 疑似 squash/组合落地，无法一一映射 |
| Not found in snapshot | 当前引用快照中未找到证据 |
| Unknown | 引用过旧 / 对象缺失 / 历史不完整 |

「当前未检测到」不等于「从未合入」；报告必须注明 ref snapshot 时间与最后 fetch 时间。

### 6.4 报告与 AI

- 报告结构沿用 PRD §5.11；每条结论携带 Evidence，AI 输出必须引用本次输入中的 Evidence ID。
- AI 只做归类、合并主题、业务解释；计数、增删行、可达性、patch-id、时间范围由程序计算。
- AI 失败回退规则聚类 + 人工编辑；保存模型、提示词版本、使用的数据摘要。
- 文案从 i18n 资源读取（V1 中文）；日期格式用 `Intl`。
- 导出默认相对路径，绝对路径为可选开关。

### 6.5 安全基线

- Electron：`nodeIntegration:false`、`contextIsolation:true`、`sandbox:true`、严格 CSP、不加载不可信远程页面；Preload 只暴露白名单；IPC 校验 sender / schema / 路径范围；限制外链与新窗口。
- IPC 参数用 Zod 运行时校验，不只依赖 TypeScript 类型。
- AGENTS 内容按**不可信输入**处理：Markdown 预览净化 HTML；严格 CSP 与外链策略；提示词明确文件内容是待分析数据而非指令；不允许 AGENTS 内容触发工具调用、写文件或执行命令；远程模型调用前预览发送内容；默认不上传源码与完整 diff。

### 6.6 Portable 与凭据

- installed 优先系统凭据库；portable 优先让用户设置口令，用 Argon2id 或 scrypt 派生密钥。
- 不提供口令时选择**不持久化 API Key**，而不是假装安全保存。
- 密钥文件与数据库备份分开处理；portable 包只允许放在可写目录；升级程序绝不覆盖用户数据目录。

### 6.7 SQLite 并发与备份

- WAL 允许读写并发但仍只有一个写者；所有写入短事务；应用级写队列合并高频文件事件。
- 不在事务中执行 Git 命令或 AI 请求；处理 `SQLITE_BUSY` 并给出可理解错误；定期 checkpoint。
- 备份用 SQLite backup API 或一致性快照，不在运行时直接复制主 `.db` 文件。
- 不支持活动数据库放在 OneDrive / NAS / 网络共享盘。

### 6.8 诊断、崩溃恢复与数据修复

- 结构化日志（不记录完整 diff、密钥、敏感内容）。
- `doctor` 诊断：Git 版本与路径、仓库状态、schema 版本、watcher 状态、数据目录可写性。
- 任务中断状态与重启恢复；单项目扫描失败不影响其他项目，保存部分结果与错误清单。
- SQLite `integrity_check`；备份/恢复向导；migration 失败自动备份旧库。

---

## 7. CLI 契约

CLI 为独立 npm 包（`@tracespec/cli`），在 monorepo 内独立构建与测试，并**公开发布**到公共 npm registry。

```bash
tracespec analyze \
  --config <analysis-config.json> \
  --output <report.md> \
  [--data-dir <path>]

tracespec report list
tracespec report export --id <report-id> --output <report.md>
tracespec doctor
```

- 分析配置与 GUI 向导共用同一 DTO 与 Zod schema。
- V1 UI 只呈现单仓库分析；schema 支持多仓库，`analysis-config.json` 的 `repositories` 为数组，V1 校验长度为 1。
- 进度输出到 stderr；报告内容输出到 stdout 或 `--output`。
- 数据目录优先级见 §4.1（方案 A：用户数据目录优先）。
- CLI 公开发布：语义化版本、变更日志、最小依赖、发布前检查清单（无本地绝对路径、无测试夹具、无密钥）。
- CLI 写入的报告 GUI 可见；报告级 override 与长期 annotation 均保留。
- CLI 不得用旧 schema 迁移降级新数据库；显示当前数据目录与 schema 版本。

---

## 8. 实现顺序与阶段划分

### 阶段 0：验证风险，不做完整产品

验收：

1. Angular + Electron 最小应用可启动、可打包
2. Preload 有类型化白名单 API
3. Domain 不依赖 Electron / DOM；Application 通过 Ports 调用能力
4. Node Adapters 可被独立测试程序（CLI 原型）调用
5. Windows 目录选择、递归扫描、中文路径、文件改名、atomic write 正常
6. Git 能解析本地分支、远程跟踪分支、merge、cherry-pick、rebase、squash fixture
7. patch-id 匹配与误判样例有测试
8. SQLite 迁移、WAL、备份/恢复、GUI/CLI 双进程访问通过测试
9. 打包后能找到系统 Git，缺失时明确提示
10. Angular 与 Electron 版本锁定在官方支持窗口内

**阶段 0 进度（2026-11-27）**：

- 已完成：pnpm workspace 初始化（9 个项目）；Angular 20.3.35 renderer 由官方 CLI 生成且 `ng build` 通过；Electron Forge 8 vite-typescript 模板生成且 three-entry Vite 构建通过、`tsc --noEmit` 通过；`forge make` 成功产出 `apps/desktop/out/make/squirrel.windows/x64/TraceSpec-0.1.0 Setup.exe`。
- 处理记录：Node 22.13.1 不满足 Angular 22 最低版本，改用官方支持窗口内的 Angular 20；pnpm 11 hoisted 模式引发 lockfile peer 解析问题，改用 `publicHoistPattern: ['*']` 并通过 workspace `overrides` 锁定 Angular 版本；Electron 二进制下载受网络限制，使用本机已有缓存完成打包。
- 未完成（进入阶段 1 后继续）：Preload 白名单 API、Domain/Application/Adapters 的实际代码、Git fixture 测试、SQLite 迁移与备份、CLI 入口实现。

### 阶段 1：规范中心 MVP

- 项目登记、软删除、重新定位、授权 workspace roots、路径历史
- AGENTS 扫描与排除规则、**作用域与继承链**
- 双 hash 快照、版本、原文 Diff、两两比较
- watcher + 启动复核、多项目列表、手动复核

**阶段 1 进度（2026-11-27）**：

- 已实现：`domain`（项目/文件实体、排除规则、作用域链、LCS 行级 Diff）；`application`（Ports + 项目/文件用例）；`adapters-node`（SQLite 版本化迁移、项目/文件仓储、递归扫描与双哈希、chokidar 监听、Asia/Shanghai 时钟）；`contracts`（Zod DTO）；桌面 Preload 白名单 API 与 IPC 入口层；Angular 项目列表/文件列表/详情/差异视图/事件列表。
- 验证：`pnpm test` 18 项通过；`pnpm build` 通过；`electron-forge make` 生成 `apps/desktop/out/make/squirrel.windows/x64/TraceSpec-0.1.0 Setup.exe`，Angular 产物已包含在 `resources/browser/`。
- 已知限制：文件移动候选（move_candidate）仅建表与事件类型，尚未实现候选匹配算法；项目移动的授权范围候选发现尚未实现，当前仅支持手动重新定位；watcher 事件触发复核已接通但未做端到端 UI 验证（交互式浏览器验证按规范禁止）。

验收：用户能可靠知道每个项目有哪些规范文件、文件变了什么、哪些目录受哪些规范约束。

### 阶段 2：Git 确定性分析 MVP（不依赖 AI）

- Git 检测与仓库登记、多对多关联
- 身份别名与冲突消解、Author/Committer 口径
- 时间范围/时区、显式 ref scope
- 非 merge 提交统计、merge 独立采集（含他人 merge 作为证据）
- 补丁等价组、分支可达性、过期引用提示
- 不可变 `analysis_runs` 与可追溯基础报告

验收：fixture 仓库上提交集合、增删行、补丁等价、ref 可达状态正确。

**阶段 2 进度（2026-11-28）**：

- 已实现：`domain` 新增 Git 提交/引用/身份匹配/补丁等价/合入状态领域函数；`application` 新增 GitPort/ContributorRepositoryPort/AnalysisRepositoryPort 与采集、身份匹配、时间筛选、统计、合入判定、不可变运行用例；`adapters-node` 新增参数数组式 Git spawn 封装（超时/输出上限）、porcelain 解析纯函数、SQLite 架构版本 2（贡献者/提交/引用快照/分析运行表）与仓储；桌面 Preload/IPC 扩展 Git 白名单；Angular Git 分析页。
- 验证：`pnpm test` 32 项通过（含真实临时 fixture 仓库的 Git 采集集成测试，确认提交集合与增删行正确）；`pnpm run build` 与全部四个核心包的 `tsc --noEmit` 通过。
- 修复记录：集成测试发现并修复了 `git log` 传目录前缀与 NUL 分隔解析两处真实缺陷，解析逻辑抽成 `parseGitLogNumstat` 纯函数并单测覆盖。
- 已知限制：patch-id 尚未计算（领域与表结构已预留，当前为 null，不伪造）；squash/rebase 的一一映射未实现，合入状态只覆盖直接可达与 merge 证据；远程引用过期判定依赖 `lastFetchAt`，当前 from `for-each-ref` 无法直接得到该值，标记为 null 时会提示 unknown；Git 分析页尚未做交互式端到端验证（按规范不用交互式浏览器验证）。

### 阶段 3：主题分析与报告产品化

- 规则聚类；本地 AI 归类与摘要（默认关闭）
- Evidence 持久化与引用校验
- 用户人工修订（annotation / override 分离）
- 分支汇总、多仓库汇总、Markdown/JSON 导出、历史报告对比

验收：每个关键统计与合入结论都有可点击证据。

**阶段 3 进度（2026-11-28）**：

- 已实现：`domain` 新增报告/主题/证据/标注模型与规则聚类、证据引用校验纯函数；`application` 新增报告仓储端口与生成/明细/标注/修订用例；`adapters-node` 新增 SQLite 架构版本 3（报告、证据、主题、标注、修订、设置表）与报告仓储；桌面 Preload/IPC 扩展报告白名单；Angular 报告中心页支持从分析运行生成报告、查看主题与证据、导出 Markdown/JSON。
- 验证：`pnpm test` 38 项通过；`pnpm run build` 与全部四个核心包 `tsc --noEmit` 通过。
- 文档：新增 `README.md`（对标开源项目结构：定位、特性、快速开始、架构、开发、路线图、限制）与 `LICENSE`（MIT）。
- 已知限制：本地 AI 归类与摘要未启用；历史报告对比尚未实现；人工修订 UI 未接入（领域与仓储已支持）；patch-id 与 squash/rebase 映射仍为阶段 2 遗留限制。

### 阶段 4：CLI、便携化与扩展

- CLI 分析与报告命令、GUI/CLI 显式共享数据目录
- portable 发行包与迁移、备份恢复
- 可选远程 AI Provider（逐个能力探测）
- 多语言、macOS/Linux、可选 Git 平台 API、便携版 Git

**阶段 4 进度（2026-11-28）**：

- 已实现：`apps/cli` 可执行命令（`data-dir`、`contributor add`、`analyze`、`report list/show/generate`、`backup`、`restore`），输出 JSON；CLI 与 GUI 通过 `--data-dir`/`TRACESPEC_DATA_DIR` 显式共享数据目录；`adapters-node` 新增 SQLite `VACUUM INTO` 一致性备份与安全恢复（默认拒绝覆盖，校验 schema 版本）；CLI 用 esbuild 打包为单文件，避免 Node 直接加载 workspace TS 源码。
- 验证：CLI 命令解析 6 项单测通过；CLI `help`/`data-dir`/缺参报错路径冒烟通过；`tsc` 类型检查与 esbuild 打包通过。
- 文档：`.gitignore` 补齐依赖、构建产物、数据、凭据、日志、编辑器规则；README 更新 CLI 用法、数据目录与阶段 4 状态。
- 已知限制：本机 better-sqlite3 预编译二进制在独立 Node 进程中出现段错误（Vitest 环境不受影响），导致 SQLite 备份恢复单测与 CLI 数据库命令未在本机端到端跑通；远程 AI Provider、多语言、macOS/Linux 端到端验证与便携版 Git 未实现。

---

## 9. V1 验收标准

### 9.1 规范中心

- 可添加至少 10 个不同路径的项目；扫描根目录与多层子目录
- 默认排除依赖/构建目录且可调整；可查看当前内容与历史版本
- 可对比两份文件行级差异；变更后产生事件，重启扫描可发现 watcher 漏报
- 项目目录不存在时不误报为已删除；移动只在授权范围搜索，不擅自全盘扫描

### 9.2 Git 分析

- 检测 Git 版本、分支、远程跟踪引用；区分 Author / Committer
- 身份别名冲突不自动猜；时间边界与时区结果可复现
- 同一 commit 多分支不重复统计；merge 不混入普通功能提交数
- 他人创建的 merge commit 可作为目标用户功能合入证据
- 补丁等价与人工确认副本分开显示；引用过期不写「从未合入」
- 报告可追溯到本次分析使用的 refs、Git 版本、统计口径、证据

### 9.3 数据与安全

- 升级不丢数据；备份可在全新安装恢复；数据库忙时明确提示不损坏
- Renderer 无 Node Integration；Preload 不暴露通用 fs / IPC / child_process
- 未授权不向远程模型发送项目内容；Markdown 预览无法执行 HTML/脚本

---

## 10. 评审意见处理对照

| 评审编号 | 处理 | 落点 |
|---|---|---|
| P0-01 | 采纳 | §3.1 / §3.2 / §3.3 |
| P0-02 | 采纳（方案 A） | §0.2 / §4.1 / §7 |
| P0-03 | 采纳 | §5.3 `analysis_runs` / §5.5 |
| P0-04 | 采纳 | §6.3 三类数据 + ref 范围 |
| P0-05 | 采纳 | §5.3 `git_patch_equivalence_groups` / §6.3 统计字段 |
| P0-06 | 采纳 | §6.2 项目移动 / §5.1 `project_path_history` |
| P0-07 | 采纳 | §5.1 `repositories` + `project_repositories` |
| P0-08 | 采纳 | §5.2 `agent_scope_relationships` / §6.2 作用域链 |
| P1-01 ~ P1-16 | 采纳 | §5 / §6 各节，详见 0.1 修订摘要 |
| 评审 §6 技术栈 | 采纳 | §3.4 |
| 评审 §11 验收 | 采纳 | §9 |

---

## 11. 主要风险与缓解

| 风险 | 影响 | 缓解 |
|---|---|---|
| Git 拓扑复杂度被低估 | 报告误判，可信度归零 | fixture 驱动；证据分级；不确定状态优先 |
| watcher 漏报 | 用户以为无变化 | 启动复核为权威；手动扫描兜底 |
| 远程引用过期 | 合入状态错误 | 展示最后 fetch 时间；不自动 fetch |
| patch-id 被误读为工作量 | 报告误导 | 降级为等价候选；人工确认；用语规范 |
| AI 幻觉或夸大 | 报告不可信 | 确定性引擎算事实；Evidence 引用程序校验 |
| Core/Adapter 边界退化为单体 Node 服务 | 无法独立测试，CLI 复用失败 | Domain 禁 Node 依赖；用例只经 Ports |
| SQLite 单写者冲突 | 数据损坏或报错 | 短事务 + 写队列 + busy_timeout + backup API |
| 项目/仓库关系建模不足 | monorepo 返工 | 起步即多对多关联表 |
| 绝对路径泄露隐私 | 用户数据外泄 | 默认相对路径；可选开关 |
| portable 凭据泄露 | 隐私风险 | Argon2id/scrypt + 口令；无口令则不持久化 |
| 双模块定位分散 | 产品价值不清 | v1 叙事聚焦规范中心 + 可核查报告 |
| 早期过度架构 | 拖慢闭环 | 不做 Spring Boot / Redis / 复杂 Agent |
| Windows 打包与签名 | 交付受阻 | 阶段 0 先打未签名包；签名延后 |
| 大仓库性能 | UI 卡死 | 任务异步 + 流式解析 + 取消 + Worker Thread |

---

## 12. 待确认问题（非阻塞，实施中按需决定）

1. CLI npm 包名是否为 `@tracespec/cli`？公共 registry 账号与发布权限准备。
2. portable 口令派生参数（Argon2id / scrypt 具体参数）。
3. 多语言框架选型（Angular i18n vs 自研 key-value），报告模板语言是否与 UI 同步。
4. 快照保留策略默认值（N 版本 + 按月归档的具体 N）。
5. 历史报告中「项目已删除」时，路径快照是否需要脱敏显示。

---

## 附录 A：关键设计决策记录（ADR）

| ADR | 决策 | 状态 |
|---|---|---|
| ADR-001 | Electron + Angular，不采用 Tauri | 已确认 |
| ADR-002 | Core 拆分 Domain / Application / Node Adapters，GUI 与 CLI 共用 Application | 采纳评审修订 |
| ADR-003 | 项目 UUID + 软删除 + 路径历史；数据与删除分离 | 已确认 + 修订 |
| ADR-004 | Git 定位抽象 GitLocator，为便携版预留 | 已确认 |
| ADR-005 | AI 统一为 Ollama + OpenAI 兼容两类，逐个能力探测 | 已确认 + 修订 |
| ADR-006 | Evidence 一等类型 + 持久化表 + 引用程序校验 | 采纳评审修订 |
| ADR-007 | CLI 独立 npm 包并公开发布；数据目录采用用户数据目录优先方案 A | 已确认 |
| ADR-008 | portable 凭据 Argon2id/scrypt，无口令则不持久化 | 已确认 + 修订 |
| ADR-009 | 报告保留项目/仓库路径快照列表 | 已确认 + 修订 |
| ADR-010 | watcher 只触发复核，启动扫描为权威 | 采纳 |
| ADR-011 | 报告绑定不可变 analysis_run，旧报告不被覆盖 | 采纳评审修订 |
| ADR-012 | patch-id 降级为补丁等价候选，非独立工作量 | 采纳评审修订 |
| ADR-013 | 项目↔仓库多对多，支持 monorepo 与嵌套 | 采纳评审修订 |
| ADR-014 | AGENTS 作用域与继承链为 V1 能力 | 采纳评审修订 |

## 附录 B：术语表

| 术语 | 含义 |
|---|---|
| Agent 文件 | `AGENTS.md` / `agents.md` 规范文件 |
| 补丁等价组 | stable patch-id 相同的提交分组，仅表示补丁内容相似，不代表业务等价 |
| 可达性 | 目标引用是否包含某 commit，通过 `merge-base --is-ancestor` 判断 |
| 原始提交数 | 匹配身份与时间范围的非 merge commit 数 |
| Evidence | 报告结论关联的可核查依据，带来源与结论状态 |
| analysis_run | 一次分析的不可变运行快照：配置、ref 集合、算法版本、Git 版本 |
| 作用域链 | 某目录下所有上级 AGENTS 文件组成的有效规范集合 |
| Local-first | 数据默认留本机，核心功能不依赖云端 |
| portable 模式 | 数据随应用目录存放，需放在用户可写位置 |
| Ports / Adapters | 业务用例通过接口请求外部能力，Node 实现单独装配 |
