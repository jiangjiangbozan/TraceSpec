# TraceSpec 0.1 全面评审与修订建议

> 评审对象：《TraceSpec 技术设计文档》0.1（2026-11-27，讨论稿）  
> 评审范围：产品定位、需求闭环、架构边界、技术栈、Git 分析模型、AGENTS 管理模型、数据模型、安全、性能、交付策略  
> 评审结论：产品方向成立；Electron + Angular + TypeScript + SQLite 可行；技术设计需要修订后再进入完整开发

---

## 0. 执行摘要

### 0.1 总体判断

TraceSpec 值得继续做。最初的两个需求并不是简单的文件管理和 Git 统计，而是两类长期工程信息管理问题：

1. **项目规范治理**：多个项目的 AGENTS 规范分散、内容不一致、层级关系不清楚，项目移动后难以追踪。
2. **开发活动审计**：按开发者身份和时间范围还原工作内容，区分真实改动、重复提交、合并记录和当前分支落地状态，并生成可核查报告。

现有技术文档最值得保留的设计包括：业务模块独立、项目 UUID、Git 事实与 AI 推断分离、Evidence 证据链、watcher 事件后复核、GUI/CLI 共享分析逻辑、项目软删除与数据清理分离。

但当前 0.1 还不应视为可以直接开工的最终设计。主要原因不是 Electron 或 Angular 选错，而是若干关键约束尚未定义清楚，部分架构表述互相矛盾，部分数据模型无法支撑文档承诺的报告能力。

### 0.2 最重要的结论

| 维度 | 结论 | 建议 |
|---|---|---|
| 产品方向 | 成立 | 保留两个核心模块，第三模块只预留扩展点 |
| Electron + Angular | 合理 | 适合本地文件、Git、进程和桌面交互；接受较大的安装体积 |
| TypeScript Core | 方向正确，边界不清 | 拆分 Domain、Application、Node Adapters，不要让纯逻辑层直接依赖 fs/SQLite/chokidar |
| SQLite | 合理 | 明确驱动、迁移、单写者策略、备份和 WAL 限制 |
| AGENTS 管理 | 需求定义不足 | 增加规范作用域、继承链、跨项目矩阵、快照保留策略 |
| Git 分析 | 最有技术难度 | 先定义采集范围、时间口径、重复改动语义、引用快照和合入证据等级 |
| AI | 方向正确 | 不让 AI 计算统计事实；AI 只能做有证据引用的语义归纳 |
| CLI | 架构可行，数据目录设计不合理 | 默认使用用户数据目录；共享 GUI 数据库必须显式指定 |
| 项目迁移检测 | 当前承诺容易过度 | 定义为“授权范围内候选发现 + 用户确认”，不能承诺无条件自动追踪移动 |

### 0.3 建议先修正的 8 项

1. 统一 Core、Application、Node Adapter 的依赖边界。
2. 修正 CLI 默认数据目录，不能默认把数据放到全局 npm 包安装目录旁边。
3. 为每次 Git 分析保存不可变的引用快照、分析配置和算法版本。
4. 明确提交采集范围：本地分支、远程跟踪分支、标签、stash、merge commit 各自怎么处理。
5. 把 `patch-id` 归类称为“补丁等价候选”，不能直接等价于“独立工作量”或“独立功能数”。
6. 让一个 Git 仓库可以关联多个项目目录，处理 monorepo 和嵌套项目。
7. 明确 AGENTS 文件的作用域、继承关系、大小写和扫描排除规则。
8. 将“项目移动自动检测”调整为授权目录范围内的候选发现与人工重新关联。

---

## 1. 产品定位与需求评估

### 1.1 建议定位

建议将 TraceSpec 定位为：

> 一个 Local-first 的开发者工程信息管理工具，用于追踪多个项目的 AI 编码规范，分析 Git 代码变更和开发活动，并将分散的工程信息沉淀为可查询、可核查、可复用的本地知识资产。

这比“AGENTS.md 管理器 + Git 提交统计器”更准确，但第一版仍只做两个闭环：

- 规范中心：项目登记 → 发现规范文件 → 追踪变化 → 比较差异 → 识别规则差异。
- Git 分析：选择仓库/身份/时间范围 → 确定性采集 → 主题整理 → 合入证据 → 人工校对 → 导出报告。

不要在 V1 把产品扩张成 IDE、代码托管平台、完整 Agent 平台或团队协作系统。

### 1.2 两个模块的关系

两个模块可以共享：

- 项目与仓库登记信息；
- 本地数据目录和 SQLite；
- 任务执行、进度、取消和错误处理；
- 报告导出、备份和设置；
- AI Provider 抽象（但 AI 调用场景和提示词应独立）。

不应共享：

- AGENTS 扫描、规则提取和文件版本模型；
- Git 提交采集、图关系分析和报告统计模型。

建议坚持“薄共享、厚独立”。两个核心模块不需要被设计成同一套业务流程。

### 1.3 目前最需要澄清的产品边界

| 问题 | 为什么重要 | 推荐默认值 |
|---|---|---|
| 项目是否只指 Git 仓库？ | 有些项目目录不一定是仓库；一个仓库可能包含多个子项目 | 项目目录与 Git 仓库分离建模 |
| 一次 Git 报告是否跨多个仓库？ | 原始需求是管理多个项目，但示例报告可能来自单仓库 | 数据模型支持多仓库；V1 UI 先支持单仓库，尽早增加多仓库汇总 |
| 关闭应用后是否继续监听？ | Electron 进程退出后 watcher 不会继续工作 | V1 仅应用运行时监听；后续提供托盘常驻/开机启动选项 |
| 项目移动后如何发现？ | 不扫描整个磁盘就不可能保证找到任意位置的新目录 | 只在用户授权的工作区根目录内搜索候选 |
| 是否只管理 AGENTS.md？ | 不同 AI 工具还有其他规范文件 | V1 默认 AGENTS.md/agents.md；内部设计支持自定义文件规则，后续扩展 |
| AI 是否自动运行？ | 本地模型仍有资源消耗，远程模型有隐私风险 | 默认关闭；用户在具体分析任务中主动启用 |

---

## 2. P0：开发前必须修正的问题

## P0-01：Core 被称为“纯 TypeScript”，但架构图又让 Core 依赖 Node 基础设施

### 现状

文档 3.1 声称 `core/` 是纯 TypeScript 库，不依赖 Electron、DOM、Angular；但 3.2 又画出 Core 直接依赖 Node fs、chokidar、SQLite 和凭据存储。文件结构中，filesystem、Git executor、Persistence 也放在 `packages/core`。

### 问题

“纯 TypeScript”不等于“没有 Node 依赖”。这里至少有三种不同概念：

- 纯领域逻辑：只处理普通数据，不访问文件、数据库或进程。
- 应用服务：编排用例，通过接口调用外部能力。
- Node 适配器：真正访问 fs、child_process、SQLite、系统密钥库和 watcher。

当前设计没有把三者严格区分。后续 CLI 和 Electron 可能都会直接 import Node 实现，导致所谓 Core 逐渐成为一个包含所有基础设施的 Node 服务包。

### 建议修正

采用轻量六边形架构/Ports and Adapters，不需要上复杂 DDD：

```text
apps/
  desktop/                 # Electron Main + Preload + Angular Renderer
  cli/                     # CLI 命令入口

packages/
  contracts/               # DTO、IPC 契约、Zod schema
  domain/                  # 纯领域对象、规则、纯函数
  application/              # 用例编排、Ports 接口
  adapters-node/            # fs、Git spawn、SQLite、watcher、凭据、Ollama
  reporting/                # Markdown/JSON 等输出格式
```

依赖方向：

```text
Angular Renderer
      │ typed IPC
      ▼
Electron Main ───────────────┐
      │                      │
      ▼                      ▼
Application Use Cases     Node Adapters
      │                      │
      └────── Ports ─────────┘

CLI ─────────────── Application Use Cases
  └─────────────── Node Adapters
```

约束：

- `domain` 不得导入 Node/Electron/Angular/SQLite。
- `application` 只依赖 `domain` 和 Ports 接口。
- `adapters-node` 实现 Ports。
- Electron Main 和 CLI 都是 Composition Root，负责实例化依赖。
- Renderer 只通过类型化 IPC 使用用例，不接触数据库、Git 命令和文件系统。

### 结论

保留“GUI/CLI 共用 Core”的目标，但将 Core 明确为 Domain + Application，而不是把所有 Node 实现都塞进去。

---

## P0-02：CLI 默认把数据放在 npm 包同目录，不可靠

### 现状

文档决定 CLI 数据目录为“CLI 可执行文件同目录的 `data/`”，并接受移动 CLI 后数据路径失效。

### 问题

全局 npm 安装目录不一定可写：

- Windows 全局 npm 目录可能位于需要管理员权限的位置；
- macOS/Linux 全局包目录可能由管理员或包管理器管理；
- npm 包升级、卸载或重装时可能影响同目录数据；
- CLI 包目录不是用户数据目录，生命周期完全不同。

“移动 CLI 后数据失效”也不只是可接受的产品取舍，它会让升级、迁移、全局安装和 GUI/CLI 共用数据库变得不稳定。

### 建议修正

数据目录优先级：

1. 命令行 `--data-dir`；
2. 环境变量 `TRACESPEC_DATA_DIR`；
3. 操作系统用户数据目录（与 GUI installed 模式一致）。

GUI：

- installed：Electron `app.getPath('userData')` 对应位置；
- portable：仅在明确的 portable 发行包中，将 `data/` 放在可写的应用目录旁边。

CLI：

- 默认使用用户数据目录；
- 显式 `--data-dir` 可指向 GUI 数据目录；
- 不要将 npm 包安装目录作为默认持久化目录。

如果 GUI 与 CLI 共用数据库：

- 必须有 schema version 检查；
- CLI 不得用旧版本迁移降级新数据库；
- 需处理同时写入和应用正在升级的情况；
- 长耗时操作避免持有数据库写锁；
- 在 UI 和 CLI 中显示当前实际使用的数据目录。

---

## P0-03：报告不可复现，缺少“分析运行快照”的完整关联

### 现状

文档保存了 Git 引用快照、提交数据和报告内容，但 `analysis_reports` 没有明确关联某一次引用快照集合、采集运行、算法版本和身份匹配配置。

### 问题

同一个仓库在不同时间运行分析时：

- 远程跟踪分支可能移动；
- 用户可能执行 fetch；
- 本地分支可能 rebase、删除或重命名；
- 贡献者别名可能被修改；
- 主题聚类和 AI 提示词可能更新。

如果报告没有绑定生成时使用的完整数据快照，后续就无法解释“当时为什么判定已合入 main”，也无法可靠重新导出旧报告。

### 建议修正

每次分析建立不可变的 `analysis_run`：

```text
analysis_run
  ├─ selected_projects / repositories
  ├─ selected_ref_snapshot_set_ids
  ├─ selected_contributor_profile + aliases snapshot
  ├─ author_date / committer_date
  ├─ time_zone + inclusive/exclusive range
  ├─ include/exclude merge / stash / tags configuration
  ├─ Git version
  ├─ collector version
  ├─ analyzer version
  ├─ identity rule version
  ├─ AI provider/model/prompt version (if used)
  └─ generated report
```

报告至少保存：

- `analysis_run_id`；
- 各仓库的 ref snapshot set ID；
- 完整分析参数；
- Git 版本和采集器版本；
- 规则/算法版本；
- 原始统计与去重统计；
- 生成时的项目/仓库路径快照；
- AI 是否参与、使用了哪个模型/提示词版本；
- 用户人工修订记录。

**旧报告默认不可被重新计算覆盖。** 用户修改规则后，应该生成一个新报告版本，或明确选择“基于当前数据重新分析”。

---

## P0-04：Git 引用采集范围不够明确，stash 和合并证据容易漏算或混算

### 现状

文档谈到“全部分支”、本地和远程跟踪引用、merge commit 分离，但没有把 Git ref 的采集白名单/黑名单写成固定规则。

### 问题

Git 历史不是一个单一线性列表。提交可以从多个分支、远程跟踪分支、标签和其他 refs 到达。同一 commit 可能被多个分支包含。stash 也是独立引用，不能只写一个含糊的 `--all` 然后假设结果完全符合业务口径。

另一个更重要的问题：如果只采集目标作者的非 merge commit，就无法分析其他同事创建的 merge commit，而这些 merge commit 可能恰好是证明目标开发者的功能分支已合入主线的关键证据。

### 建议修正

分开采集三类数据：

1. **提交图数据**：采集用于判断祖先关系的提交和父子关系，必要时包含非目标作者提交。
2. **贡献提交数据**：按身份、作者/提交者口径、时间范围筛选，统计目标开发者的非 merge commit。
3. **集成证据数据**：独立采集 merge commit、目标主线引用、远程跟踪引用和相关合并关系，不要求 merge commit 作者必须是目标开发者。

V1 建议的默认引用范围：

- 本地分支 `refs/heads/*`：纳入；
- 已存在的远程跟踪分支 `refs/remotes/*`：可选纳入；
- 标签 `refs/tags/*`：默认不参与贡献提交集合，可作为发布锚点；
- stash `refs/stash`：默认排除；
- notes、replace、bisect 等特殊 refs：默认排除；
- detached HEAD：提供单独选项，不默认混入“全部分支”。

报告必须写清楚实际采集的 ref 名称和对象 ID，而不能只写“全部分支”。

### 特别注意

远程跟踪分支不是服务器实时状态。它只是本地最后一次 fetch 后记录的引用。报告应写明“本次分析使用本地远程跟踪引用，最后 fetch 时间为……”。默认不自动 fetch。

---

## P0-05：patch-id 去重不能被解释为“独立工作量”或“独立功能数”

### 现状

文档将相同 patch-id 的提交归为一个独立改动，并在报告中给出原始统计与去重统计。

### 问题

`git patch-id` 的定位是帮助寻找可能重复的补丁。它忽略行号，stable 模式会忽略补丁中的空白，并允许文件 diff 顺序变化。它非常适合找 cherry-pick/rebase 的等价补丁候选，但不能证明两个提交在业务语义上完全等价，更不能直接推导某个开发者只做了一份工作。

例如：

- 同一个修复被移植到两个长期维护的版本分支，代码补丁相同，但两次发布维护都可能是必要工作；
- 同一改动在两个仓库中被复制，patch-id 相同，但实际维护上下文不同；
- 两个提交的 patch-id 不同，也可能是同一需求在不同代码结构上的实现；
- squash merge 后，一个大补丁可能覆盖多个小提交，单个 commit 的 patch-id 无法直接匹配。

### 建议修正

不要使用“独立改动数”作为无条件确定性字段。建议拆成：

- 原始提交数：匹配身份和时间范围的非 merge commit 数；
- 补丁等价组数：按 stable patch-id 分组后的组数；
- 等价副本数：每组中额外的 commit 数；
- 疑似重复组数：弱信号匹配，需要人工确认；
- 经用户确认的重复副本数；
- 功能主题数：由主题归并结果产生，不能由 patch-id 推导。

报告用语建议：

- “检测到 2 组 patch-id 等价提交”；
- “经人工确认，其中 2 个提交是跨分支同步副本”；
- “独立需求/功能数量无法仅凭 patch-id 自动证明”。

`patch-id` 应作为一条 Evidence，而不是最终业务结论。

---

## P0-06：项目移动“自动检测”必须降级为有边界的候选发现

### 现状

产品目标包含项目移动后自动感知，设计采用 UUID + 路径属性，但没有明确应用如何知道用户把项目移到了哪个新位置。

### 问题

当用户把项目目录移动到一个任意的新位置时，旧路径 watcher 只能发现目录或文件消失。应用没有权限也没有可靠机制自动扫描整块磁盘寻找它。

仅靠 Git remote URL、项目名或文件内容 hash 也不能唯一确认目录身份：用户可以有多个同一仓库的 clone，多个项目也可能使用相同模板文件。

### 建议修正

将行为定义为：

1. 原路径失效后，将项目状态置为 `path_missing`；
2. 在用户明确授权的 `workspace_roots` 中搜索候选；
3. 使用 `.git` common dir 信息、仓库 remote、HEAD、项目文件特征和文件清单生成候选匹配分；
4. 展示候选路径及匹配依据；
5. 用户确认后更新项目路径，并保留路径历史；
6. 没有候选时允许手动重新定位。

不要扫描整个 C/D 盘，也不要仅凭文件名或 remote URL 自动认定为同一个项目。

建议 UI 表述为“发现可能移动的项目”，而不是“自动定位项目新位置”。

---

## P0-07：项目与 Git 仓库的关系应该建模为多对多或显式关联表

### 现状

设计目标写的是项目与仓库 `0..n`，但 `git_repositories` 表通过 `project_id` 外键绑定一个项目。

### 问题

真实开发环境会出现：

- 一个 monorepo 中登记多个项目子目录；
- 项目目录本身不是仓库，但其父目录才是 Git 仓库根；
- 一个仓库根目录被多个项目视图引用；
- 仓库内还有嵌套 Git 仓库（例如 vendor/子模块，V1 可以拒绝子模块，但必须检测）。

单一 `project_id` 会限制后续多项目汇总，也会造成重复仓库采集。

### 建议修正

将仓库作为独立实体，用关联表连接：

```text
projects
  id
  root_path

repositories
  id
  canonical_git_dir
  worktree_root
  remote_fingerprint
  repo_type

project_repositories
  project_id
  repository_id
  relation_type   # root | ancestor | nested | selected_scope
  path_scope
```

V1 即使只允许一个项目关联一个仓库，也建议提前采用关联表，避免后续迁移。

如果确定永远不支持 monorepo 子项目分析，也可以不做多对多，但必须在 PRD 明确限制，而不是在数据模型和产品描述中同时声称支持多个项目。

---

## P0-08：AGENTS 文件缺少“规范作用域”模型

### 现状

目前设计主要关心发现、索引、快照、原文 Diff 和 Markdown 结构化比较。

### 问题

AGENTS 文件不只是普通文档。它通常是对某个目录及其子目录中的 Agent 行为施加约束的规范文件。一个项目可能有：

```text
project/
  AGENTS.md
  src/
    AGENTS.md
    admin/
      AGENTS.md
  tests/
    AGENTS.md
```

只做文件列表和两份文件文本 Diff，不能回答：

- `src/AGENTS.md` 是否补充或覆盖根目录规范？
- 某个文件实际受到哪些规范共同约束？
- 两个项目的根规范相同，但某个子目录规范完全不同，是否会影响 Agent 行为？
- 同一条规则在上层要求 A、下层要求 B，是否构成冲突？

### 建议修正

将两个概念分开：

1. **文件发现与版本追踪**：发现有哪些规范文件、文件内容如何变化。
2. **规范作用域分析**：某个规范文件影响哪个目录；某个目录的有效规范由哪些上级文件组成。

V1 至少要实现：

- 每个 AGENTS 文件的相对路径；
- 作用域根目录；
- 父级 AGENTS 链；
- 子级补充规范；
- 冲突/重复/缺失的提示（先基于规则和用户确认，不要让 AI 直接判定法律意义上的冲突）。

还要明确文件名大小写和自定义规则。Windows/macOS 的文件系统可能大小写不敏感，但也存在大小写敏感卷；不能只根据操作系统名称假设文件系统行为。

---

## 3. P1：重要但可以按模块进入开发前修正的问题

## P1-01：项目路径、仓库路径和授权扫描根目录是三种不同概念

目前 `projects.root_path`、`git_repositories.path` 和 `workspace_roots.path` 容易混淆。

建议明确：

- `workspace_root`：用户授权应用扫描或发现项目的上层目录；
- `project_root`：用户登记的项目边界；
- `repository_root`：Git 仓库根目录；
- `scan_scope`：项目内具体被扫描的相对路径集合。

扫描不能无条件穿越项目根目录，也不能跟随 symlink 跳出用户授权范围。

## P1-02：AGENTS 快照应该同时保留原始 hash 和规范化文本 hash

当前设计提到换行统一为 `\n`，但如果只保存规范化内容，就无法区分：

- 实际规范内容发生变化；
- 只有 CRLF/LF 换行变化；
- BOM、编码或尾随空格变化。

建议保存：

- `raw_sha256`：原始字节 hash；
- `normalized_sha256`：统一编码/换行处理后文本 hash；
- `encoding`、`bom`、`newline_style`；
- 原始文件大小和解析状态。

Diff 默认忽略纯换行差异，同时允许用户查看原始文件变化。

## P1-03：移动检测和内容 hash 去重不是同一件事

同一内容的 AGENTS 文件可能被复制到多个目录。若仅凭 hash 匹配为移动，会把复制误判成移动。

建议：

- 唯一候选时可以给高置信度；
- 一个旧文件对应多个新路径时必须标记歧义；
- 对于复制和移动无法区分的情况，不自动合并文件身份；
- 文件版本记录和路径实体分开，避免一份内容被强制映射成一个文件实例。

## P1-04：监听器生命周期和资源占用没有定义

Chokidar 能归一化跨平台事件，并处理 atomic writes、分块写入和 polling，但 watcher 仍会递归观察指定范围，监控过多目录会造成资源浪费。

建议：

- V1 只在应用运行时监听；
- 项目添加时先完整扫描，再启动 watcher；
- 大项目允许关闭实时监听，仅启动时扫描；
- 项目根目录重叠时尽量复用 watcher 或合并扫描计划；
- 排除 `.git`、`node_modules`、`vendor`、`dist`、`build`、缓存目录等；
- 保留用户自定义排除规则；
- 监听事件只生成待复核任务，不能直接当作最终文件状态；
- 提供“立即重新扫描”和“监听状态”入口。

## P1-05：SQLite WAL 不等于多进程无锁并发

WAL 允许读写同时进行，但仍然只有一个写者；WAL 也不适用于网络文件系统。CLI 和 GUI 可能同时写数据库，所以 `busy_timeout` 是必要条件，但还不够。

建议：

- 所有写入通过短事务完成；
- 不要在数据库事务中执行 Git 命令或 AI 请求；
- 建立一个应用级写入队列，合并高频文件事件；
- 处理 `SQLITE_BUSY` 并提供可理解错误；
- 定期 checkpoint；
- 备份使用 SQLite backup API 或一致性快照，不能在数据库运行时随意只复制主 `.db` 文件；
- 明确不支持把活动数据库放在 OneDrive、NAS、网络共享盘等路径。

## P1-06：数据库外键和索引需要加强

当前 DDL 是草案，至少需要补充：

- 所有外键的 `ON DELETE` 行为；
- `PRAGMA foreign_keys = ON`；
- 路径规范化后唯一性策略；
- `git_commit_files.commit_id`、`agent_file_versions.file_id`、报告外键索引；
- `git_ref_snapshots` 的快照集合维度；
- `analysis_reports` 到 `analysis_runs` 的关联；
- `report_evidences` 证据表；
- `agent_file_versions` 对 snapshot/file 的唯一约束，避免重复版本；
- schema migration 回滚/备份策略。

SQLite 不支持所有数据库的完整 ALTER TABLE 行为，迁移脚本应使用可重复测试的版本化 migration。

## P1-07：`report_corrections` 的语义混淆

当前唯一约束是 `(repo_id, commit_hash, field)`，这意味着用户对某个 commit 的主题修正会跨报告复用。

这可能是合理的“全局提交注释”，但它不是某份报告独有的修正。

建议拆成：

- `commit_annotations`：仓库/提交级别长期人工标注；
- `report_overrides`：单份报告特有的修改；
- 报告生成时记录使用了哪些 annotation 版本。

这样重新生成报告时，才不会意外覆盖历史报告中的人工整理结果。

## P1-08：Evidence 表结构目前不够支撑“强制证据关联”

当前只有 TypeScript Evidence 类型，没有持久化 evidence 表；报告只保存 `evidence_ids` JSON，缺乏外键约束和数据完整性。

建议增加：

```text
report_evidences
  id
  analysis_run_id
  kind
  source_id
  repo_id
  commit_hash
  ref_snapshot_id
  file_path
  line_start
  line_end
  claim_status       # verified | inferred | unavailable
  confidence
  collected_at
  payload_json
```

同时要区分：

- 原始事实证据；
- 规则计算结果；
- AI 归纳结果；
- 用户确认结果。

AI 输出的 evidenceRefs 必须通过程序校验，只允许引用本次提供给模型的 Evidence ID。引用存在不代表结论一定正确，因此仍应保留 `AI-derived` 标识和用户校对能力。

## P1-09：Git 增删行统计口径必须固定

需要确定：

- 普通 commit 的 diff 与哪个 parent 比较；
- root commit 如何比较空树；
- merge commit 是否排除统计、如何展示冲突解决改动；
- binary 文件如何统计；
- rename/copy 如何计数；
- submodule 变更如何展示；
- `.gitattributes`、textconv、外部 diff、空白处理如何固定；
- revert commit 是否作为一个真实变更单独统计；
- 同一个 commit 出现在多个分支时是否只算一次。

推荐：默认统计非 merge commit 相对其唯一 parent 的变更；merge commit 单独列集成证据；根提交相对空树；二进制文件只统计文件数，不伪造行数。

采集时使用 Git 的机器可读输出和 NUL 分隔，避免解析提交说明中的换行、空格和特殊路径时出错。禁用外部 diff/textconv，固定 rename 检测和 diff 算法，并将这些参数写入分析配置。

## P1-10：Author Date 与 Committer Date 应是用户可选的统计口径

Author Date 更接近作者原始创作时间；Committer Date 更接近提交进入当前历史的时间。rebase/cherry-pick 可能重写 committer date，author date 通常保留。

建议：

- 默认按 Author Date；
- 高级选项允许 Committer Date；
- 同时保存原始时间戳和原始时区偏移；
- 自然日边界按用户选择的 IANA 时区计算；
- 日期范围使用 `[start, endExclusive)`；
- 报告明示时间口径和时区。

## P1-11：分支归属只能部分推断，不能将“当前包含提交的分支”写成“原始分支”

Git 不保存一个 commit 是“从哪个分支创建”的永久标签。分支名只是指向 commit 的引用，分支可以重命名、删除、重建和移动。

建议报告字段拆成：

- `reachable_refs`：当前引用可达列表，确定性事实；
- `exclusive_refs`：相对指定主线的独有提交集合，确定性计算；
- `source_branch_candidates`：来源分支候选，推断；
- `merge_evidence`：merge commit/父提交/目标 ref 证据；
- `original_branch`：默认不提供，除非用户提供 MR/PR 元数据或有可信的历史证据。

分支统计应说明是当前拓扑视图，不是历史上真实创建路径的完整还原。

## P1-12：合入状态不能只有 patch-id 和祖先关系

建议将状态进一步拆成：

| 状态 | 解释 |
|---|---|
| Directly reachable | 提交 hash 可由目标 ref 到达 |
| Merge commit evidence | 检测到目标功能分支作为父链进入目标主线 |
| Patch-equivalent candidate | 主线存在相同 patch-id 的提交 |
| Squash/combined candidate | 检测到可能的 squash/组合落地，但无法严格一一映射 |
| Not found in snapshot | 当前引用快照中未找到证据 |
| Unknown | 引用过旧、对象缺失或历史不完整 |

“当前未检测到”不等于“从未合入”。报告必须注明 ref snapshot 的时间。

未来可以增加 GitLab/GitHub/Gitea 等平台 API 作为 MR/PR 证据源，但这不应该成为 V1 的强依赖。

## P1-13：AI 语义归纳所需输入需要明确

如果只把提交说明和文件路径传给模型，很多真实开发内容无法准确还原。用户提供的示例中，功能描述大量依赖具体 Diff 细节。

建议采用分级输入：

1. 默认：提交说明、文件路径、统计数据、符号/函数名称变化（如果可以稳定提取）；
2. 本地 AI：可选传入 Diff 摘要或完整 Diff；
3. 远程 AI：先预览数据范围，默认不发送完整 Diff；
4. 对每项结果保存使用的数据摘要、模型、提示词版本和证据引用。

AI 只负责归类、合并主题、解释业务含义；增删行、提交数量、可达性、patch-id 和时间范围必须由程序计算。

## P1-14：AGENTS 文件内容属于不可信输入

仓库里的 Markdown 可能包含恶意链接、HTML、脚本片段，或针对模型的 Prompt Injection 文本。

建议：

- Markdown 预览必须净化 HTML；
- CSP、外链打开策略要严格；
- 模型提示词明确要求将文件内容视为待分析数据，而不是执行指令；
- 不允许 AGENTS 内容触发工具调用、文件写入或命令执行；
- 远程模型调用前显示可能发送的文件内容和路径；
- 默认不上传项目源码和完整 diff。

## P1-15：Portable 数据目录和凭据加密还不够具体

“加密本地文件”本身不解决密钥管理。机器指纹不是可靠的秘密，不能单独作为加密密钥。

建议：

- installed 模式优先使用系统凭据库；
- portable 模式优先让用户设置口令，通过 Argon2id 或 scrypt 派生密钥；
- 如果不提供口令，选择不持久化 API Key，而不是假装安全地保存；
- 密钥文件和数据库备份分开处理；
- portable 包只允许放在用户可写目录；
- 安装版升级程序绝不能覆盖用户数据目录。

## P1-16：缺少诊断、崩溃恢复和数据修复流程

建议增加：

- 结构化应用日志（不记录完整 Diff、密钥和敏感内容）；
- Git 诊断命令和环境检查；
- 任务中断状态与重启恢复策略；
- SQLite integrity check；
- 备份/恢复向导；
- 数据库迁移失败时自动备份旧库；
- 单个项目扫描失败不应导致所有项目不可用；
- 每个扫描任务保存部分成功结果与错误清单。

---

## 4. AGENTS 规范中心：建议补充的用户功能

### 4.1 V1 必须有

| 功能 | 说明 | 优先级 |
|---|---|---|
| 项目登记 | 手动选目录、添加多个项目、重命名、标签 | P0 |
| 自动发现 | 扫描项目根目录和子目录内的 AGENTS.md/agents.md | P0 |
| 排除规则 | 默认忽略 .git、依赖、构建产物和缓存目录，允许自定义 | P0 |
| 文件树 | 展示规范文件相对路径、层级、更新时间、状态 | P0 |
| 文件预览 | 安全 Markdown 预览、原文查看 | P0 |
| 版本快照 | 内容变化时保留历史版本，可查看时间线 | P0 |
| Diff | 行级原文 Diff，明确新增、删除、修改 | P0 |
| 跨项目比较 | 至少支持两份规范并排比较 | P0 |
| 移动/删除提醒 | 文件新增、修改、删除、疑似移动 | P0 |
| 手动复核 | 一键重新扫描，处理监听漏报 | P0 |

### 4.2 建议加入的高价值功能

**A. 规范差异矩阵**

选择多个项目后，把规则按类别组织：

- 技术栈与项目结构；
- 编码规范；
- 测试要求；
- Git 提交规范；
- 安全要求；
- AI 工具行为约束；
- 禁止事项；
- 代码审查要求。

显示“共同规则、项目特有规则、缺失规则、潜在冲突”。分类可以由规则解析 + AI 辅助，但必须允许用户修正。

**B. 有效规范链**

打开某个子目录时，展示其上级目录的所有 AGENTS 文件，以及当前目录的局部规范。这样用户能知道 Agent 在该目录下实际会受到哪些规范约束。

**C. 个人规范基线**

允许用户维护一套“个人推荐规则”，与多个项目进行对照，但 V1 不自动把规则写入项目。

**D. 历史变化通知**

显示某个项目的规范从什么时候开始变化、哪些规则被删除、是否出现与团队约定不一致的变化。

### 4.3 可以延后的功能

- 自动修改和同步 AGENTS 文件；
- 向 Cursor/Claude Code/Codex 等工具自动注入配置；
- 完整支持所有 AI 工具规范文件格式；
- 自动修复规则冲突；
- 团队远程共享规范库。

这些会显著增加误操作风险，且不是当前核心需求。

---

## 5. Git 开发活动分析：建议补充的用户功能

### 5.1 V1 必须有

| 功能 | 说明 | 优先级 |
|---|---|---|
| 仓库检测 | 自动识别 Git root、分支、远程和 Git 版本 | P0 |
| 身份配置 | 邮箱、作者名别名、身份冲突处理 | P0 |
| 时间范围 | 自定义起止日期、时区、Author/Committer Date | P0 |
| 提交列表 | 原始提交、作者、时间、说明、文件数、增删行 | P0 |
| Merge 记录 | 单独展示合并提交和集成证据 | P0 |
| 重复补丁 | patch-id 等价组与人工确认 | P0 |
| 分支状态 | 当前可达 ref、主线可达性、引用过期提示 | P0 |
| 主题归类 | 将提交归入功能主题，支持人工调整 | P0 |
| 报告预览 | 生成后可以编辑标题、主题和解释 | P0 |
| 导出 Markdown | 保留统计口径、证据和附录 | P0 |

### 5.2 建议加入的高价值功能

**A. 时间线视图**

按天展示提交活动和功能主题，帮助用户快速回忆某天做了什么。

**B. 目录/模块贡献热区**

按目录或文件分组展示改动次数、增删行、持续时间。这比单纯增删行更能帮助用户理解工作集中在哪些模块。

**C. Revert 与后续修复识别**

识别 revert commit、回滚后重新实现、连续修复链。否则报告可能把先新增后回滚的代码也当作净交付成果。

**D. 代码 churn 与净变化分开**

至少展示：

- 新增行；
- 删除行；
- 净变化；
- 文件变更数；
- binary 文件数。

不要把新增行数直接解释成工作量或产出质量。

**E. 多仓库汇总**

用户选择多个项目后，可以生成统一报告，同时保留每个仓库的独立统计。这个功能非常符合产品的多项目定位，但可以在单仓库分析稳定后实现。

**F. 可复核报告**

报告中的 commit hash、文件路径、分支名应可点击：打开提交详情、查看 Diff、复制 Git 命令、在文件管理器打开仓库。

**G. 报告模板**

提供“个人工作总结”“周报/月报”“项目交付记录”“简历项目经历素材”等模板。不同模板复用同一套事实数据，不重复采集。

### 5.3 不应做的错误指标

不要输出“代码量 = 工作效率”“提交越多 = 贡献越大”“新增行越多 = 产出越高”这样的评价。应将它们呈现为客观活动数据，不推断开发者价值。

---

## 6. 技术栈可行性评估

## 6.1 Electron：推荐保留

适合原因：

- 需要长期访问本地项目目录；
- 需要启动 Git 进程并流式读取输出；
- 需要递归监听目录变化；
- 需要 SQLite 和系统凭据库；
- 需要跨平台桌面安装包；
- Angular Renderer 与 TypeScript Node 主进程可以共享 DTO 和用例。

代价：安装包和内存占用比 Tauri 大；Electron 需要认真处理 IPC、安全和升级。对 TraceSpec 这种本地工具，这些代价可以接受。

### Electron 安全基线

- `nodeIntegration: false`；
- `contextIsolation: true`；
- `sandbox: true`；
- 严格 CSP；
- 不加载不可信远程页面；
- Preload 只暴露业务白名单 API；
- IPC 校验 sender、参数 schema、调用权限和路径范围；
- 不直接暴露 `ipcRenderer`、`fs`、`child_process`；
- 对 `shell.openExternal`、导航和新窗口进行限制；
- 使用当前受支持的 Electron 版本并及时更新。

## 6.2 Angular：推荐保留，但需要锁定支持版本

Angular 对这个工具没有技术障碍。它适合复杂状态页面、表格、树、Diff 视图和类型化业务层。你本身熟悉 Angular，能够降低实现成本。

建议：

- 采用当前受支持的 Angular 版本；
- 若偏向稳定，优先评估当前 LTS 主版本；若希望跟随最新平台能力，评估当前 Active 主版本；
- 不建议新项目从 Angular 18 起步，因为它已经不在官方支持窗口；
- 使用 Standalone、Signals、严格 TypeScript；
- UI 不直接访问 Node；
- IPC DTO 和请求参数用 Zod 等 schema 在运行时校验，而不是仅依赖 TypeScript 类型。

## 6.3 TypeScript / Node.js：推荐

Core、CLI、Electron Main 都使用 TypeScript。统一 Node 版本和包管理器；建议 pnpm workspace 管理 monorepo。

注意：Electron 内嵌 Node 运行时与本机单独安装的 Node 版本不是一回事。CLI 可以依赖系统 Node，但 Desktop 的 Node API 可用性以选定 Electron 版本实际捆绑的 Node 为准。

## 6.4 SQLite：推荐，但必须选定驱动

SQLite 足够支撑单用户本地工具，不需要 Spring Boot、MySQL、Redis 或本地 HTTP 服务。

驱动选择建议：

- 优先评估 `better-sqlite3`：API 简洁、成熟、适合单机应用；但属于 native addon，需要针对 Electron ABI 重建，并处理 ASAR unpack。
- 也可以评估 `sqlite3` 或官方 WASM 方案，但要比较异步行为、性能和打包复杂度。
- 不建议仅因为 Node 有 `node:sqlite` 就直接依赖它，必须先确认所选 Electron 捆绑的 Node 版本、API 稳定性和打包支持。

若使用同步 SQLite 驱动，大型导入/查询不要阻塞 Electron Main Event Loop；可把数据库工作放在 Worker Thread 或专门的数据进程中。

## 6.5 Chokidar：推荐，但它不是“可靠性保证”

Chokidar 适合跨平台目录监听。仍然需要：

- 监听范围限制；
- 排除目录；
- atomic write 与 awaitWriteFinish 配置；
- 网络盘/特殊文件系统下的 polling 策略；
- 启动/手动全量复核；
- watcher 断开后的恢复机制。

不要在添加项目时对整个用户磁盘启动递归 watcher。

## 6.6 Git CLI + spawn：推荐

使用系统 Git CLI 是合理选择，尤其是你要使用 `merge-base`、`patch-id`、`rev-list`、`diff-tree` 等成熟命令。

建议：

- `spawn(executable, args, { shell: false })`；
- 参数数组，禁止拼接 shell 命令字符串；
- 明确 cwd；
- 设置超时、取消、最大输出和流式解析；
- 禁止交互式密码提示；
- 记录 Git 版本和退出码；
- 为 Windows 路径、中文路径、特殊字符、提交说明换行和 NUL 分隔输出建立测试；
- 不要用 `simple-git` 和自定义 spawn 混合出两套执行规则，薄封装直接使用 spawn 是合理的。

## 6.7 AI：可选，不应成为架构中心

建议 AI Provider 只做可替换的语义服务：

- 本地 Ollama 是 V1 可选实现；
- 未检测到 Ollama 时，核心功能照常运行；
- 默认不自动下载模型；
- 提示词和输出 schema 版本化；
- 输出用 Zod 验证；
- 失败时回退到规则聚类和人工编辑；
- 不允许 AI 执行命令或直接修改用户仓库。

OpenAI-compatible 不是所有厂商完全兼容的保证。后续每个 Provider 都需要能力探测、模型参数映射和集成测试。

---

## 7. 推荐的修订版架构

```text
┌──────────────────────────────────────────────┐
│                 Presentation                 │
│  Angular Renderer / CLI Command Interface    │
└──────────────────────┬───────────────────────┘
                       │
             Typed IPC / Application API
                       │
┌──────────────────────▼───────────────────────┐
│              Application Layer               │
│ ProjectUseCases / AgentUseCases / GitUseCases │
│ ReportUseCases / BackupUseCases / TaskUseCases│
└──────────────────────┬───────────────────────┘
                       │ Ports
┌──────────────────────▼───────────────────────┐
│                 Domain Layer                  │
│ Project / AgentFile / Commit / RefSnapshot    │
│ Evidence / AnalysisRun / Report / Rules       │
│ Pure functions: identity / time / stats       │
└──────────────────────────────────────────────┘
                       ▲
                       │ implements Ports
┌──────────────────────┴───────────────────────┐
│                Node Adapters                  │
│ FileSystem / Chokidar / Git Spawn / SQLite    │
│ Credential Store / Ollama / Export            │
└──────────────────────▲───────────────────────┘
                       │
            Electron Main / CLI Composition
```

关键规则：业务用例不直接 `new Database()`、不直接 `spawn('git')`。它通过接口请求仓库、文件、数据库能力；Electron 和 CLI 装配同一套 Node Adapter。

---

## 8. 建议调整的数据模型

不需要一次性设计到极致，但建议在阶段 0 结束前至少确定以下结构。

### 8.1 项目和仓库

```text
projects
project_path_history
workspace_roots
repositories
git_worktrees                 # V1 可不开放，但保留独立实体空间
project_repositories
```

### 8.2 AGENTS 文件

```text
agent_files
agent_snapshots
agent_file_versions
agent_scan_runs
agent_file_events
agent_scope_relationships      # 文件作用域/父子继承链
```

### 8.3 Git 采集与分析

```text
contributor_profiles
contributor_aliases
contributor_match_decisions

git_collection_runs
git_ref_snapshot_sets
git_ref_snapshots
git_commits
git_commit_files
git_commit_ref_memberships
git_patch_equivalence_groups

git_merge_evidence
analysis_runs
analysis_run_commits
analysis_reports
report_evidences
report_themes
commit_annotations
report_overrides
```

### 8.4 需要调整的字段与语义

- `project_path_snapshot` 不应只是一条路径，跨项目报告需要路径快照列表。
- `git_repositories.project_id` 建议改为 `project_repositories` 关联。
- ref snapshot 要有 snapshot set，报告引用整个集合，而不是零散 ref。
- `analysis_reports` 必须关联 `analysis_runs`。
- `report_evidences` 不应只用 JSON ID 数组。
- `report_corrections` 拆成长期 commit annotation 与报告级 override。
- `git_commits` 要保存原始 author/committer 字段，不要只保存归一化身份。
- 文件路径和大小写策略要存储文件系统探测结果，而不是仅基于 OS 名称。
- 快照保留策略和数据库清理必须有正式设计。

---

## 9. 修订后的开发路线

### 阶段 0：先验证风险，不做完整产品

目标：证明 Electron、Node、SQLite、Git、watcher 和 Core/Adapter 边界能一起工作。

验收：

1. Angular + Electron 最小应用可启动、可打包；
2. Preload 有类型化白名单 API；
3. Core/Domain 不依赖 Electron/DOM；
4. Node Adapter 可被 CLI 测试程序调用；
5. Windows 目录选择、递归扫描、中文路径、文件改名和 atomic write 可正常工作；
6. Git 能解析本地分支、远程跟踪分支、merge、cherry-pick、rebase、squash 等 fixture；
7. patch-id 的匹配与误判样例有测试；
8. SQLite 迁移、WAL、备份/恢复、GUI/CLI 双进程访问通过测试；
9. 打包后能够找到系统 Git，缺失时给出明确提示。

### 阶段 1：规范中心 MVP

- 项目登记、软删除、重新定位；
- 授权 workspace roots；
- AGENTS 文件扫描和排除规则；
- 层级作用域；
- 快照、版本、Diff；
- watcher + 启动复核；
- 多项目列表和两两比较；
- 手工重新扫描。

验收重点：用户能可靠知道每个项目有哪些规范文件、文件变了什么、哪些目录受到哪些规范约束。

### 阶段 2：Git 确定性分析 MVP

- Git 检测和仓库登记；
- 身份别名和冲突消解；
- 时间范围/时区/Author Date；
- 显式 ref scope；
- 非 merge 提交统计；
- merge 独立采集；
- patch 等价组；
- 分支可达性和过期引用提示；
- 可追溯基础报告；
- 先不依赖 AI。

验收重点：对 fixture 仓库能给出正确的提交集合、增删行、重复补丁和 ref 可达状态。

### 阶段 3：主题分析与报告产品化

- 规则聚类；
- 本地 AI 归类和摘要；
- Evidence 校验；
- 用户人工修订；
- 分支汇总；
- 多仓库汇总；
- Markdown/JSON 导出；
- 历史报告对比。

验收重点：报告不仅看起来完整，而且每一个关键统计和合入结论都有可点击证据。

### 阶段 4：CLI、便携化与扩展

- CLI 分析与报告命令；
- GUI/CLI 显式共享数据目录；
- portable 发行包和迁移；
- 备份恢复；
- 可选远程 AI Provider；
- 多语言；
- macOS/Linux；
- 可选 Git 平台 API。

---

## 10. 需要需求方明确的关键问题

下面是值得在下一版 PRD/技术设计前确认的问题。每项给出建议默认值，避免讨论陷入无限选项。

| # | 需要明确的问题 | 推荐默认值 |
|---|---|---|
| 1 | TraceSpec 是否始终是个人本地工具，还是将来准备公开分发给其他开发者？ | V1 个人工具，但数据结构和安装包按可分发产品设计 |
| 2 | AGENTS 是否只包含 AGENTS.md/agents.md？ | V1 只扫描这两种；内部支持用户自定义文件名规则 |
| 3 | 是否需要分析规范文件的层级继承和实际作用域？ | 需要，这是 AGENTS 模块区别于普通文件管理器的关键价值 |
| 4 | 应用退出后是否仍需要持续监控项目变化？ | V1 不需要；后续托盘常驻/开机启动可选 |
| 5 | 项目移动后是否允许只在用户指定目录中搜索？ | 允许；不全盘扫描，找到候选后由用户确认 |
| 6 | 一次 Git 报告是否需要同时统计多个仓库？ | 长期需要；V1 可先单仓库闭环，但 schema 从一开始支持多仓库 |
| 7 | Git 贡献归属按 Author、Committer 还是二者？ | 默认 Author；提供 Committer 视图；保留原始两套身份 |
| 8 | 远程跟踪分支是否默认参与合入判断？ | 参与，但必须展示最后 fetch 时间；不自动 fetch |
| 9 | stash、标签和 detached HEAD 是否纳入贡献统计？ | stash/标签默认不计；detached HEAD 单独选项 |
| 10 | AI 是否允许读取完整 Diff？ | 本地 AI 可由用户开启；远程 AI 每次明确预览并授权 |
| 11 | 报告是否需要可编辑并长期保留人工校对？ | 需要；用户修订与原始计算结果分开存储 |
| 12 | AGENTS 历史快照保留多久？ | 默认保留最近 N 个版本 + 按月归档，允许无限保留；由用户选择 |
| 13 | 是否要支持公司内网/特殊 Git 服务的 MR 信息？ | V1 不依赖 API；后续通过通用 Provider 接入 |
| 14 | 是否发布独立 npm CLI 包？ | 先在 monorepo 内独立构建和测试，确认需求后再公开发布 |

---

## 11. V1 验收标准建议

### 11.1 规范中心

- 可以添加至少 10 个不同路径的项目；
- 能扫描根目录和多层子目录；
- 默认排除依赖/构建目录，且用户可调整；
- 可以查看任意 AGENTS 文件当前内容和历史版本；
- 可以对比两份文件的行级差异；
- 文件变更后能产生事件，应用重启后扫描能发现 watcher 未捕获的变化；
- 项目目录不存在时不会误报为已删除项目；
- 项目迁移只在授权范围内搜索，不擅自全盘扫描。

### 11.2 Git 分析

- 能检测 Git 版本、分支和远程跟踪引用；
- 能明确区分 Author 和 Committer；
- 身份别名冲突时不自动猜；
- 时间范围边界和时区结果可复现；
- 同一个 commit 被多个分支包含时不会重复统计；
- merge commit 不混入普通功能提交数；
- 其他人创建的 merge commit 可以作为目标用户功能合入证据；
- patch-id 等价与人工确认重复副本分开显示；
- 引用过期时不把“未检测到合入”写成“从未合入”；
- 报告能够追溯到本次分析使用的 refs、Git 版本、统计口径和证据。

### 11.3 数据与安全

- 应用升级不丢数据；
- 备份可在全新安装环境恢复；
- 数据库忙时显示明确提示，不损坏数据；
- Renderer 无 Node Integration；
- Preload 不暴露通用 fs/IPC/child_process；
- 未授权时不会向远程模型发送项目内容；
- Markdown 预览无法执行任意 HTML/脚本。

---

## 12. 最终建议

### 12.1 不需要推翻重做的内容

- Electron + Angular：保留。
- TypeScript：保留。
- SQLite：保留。
- Git CLI + spawn：保留。
- Chokidar：保留，但要有复核和 watcher 生命周期设计。
- Local-first：保留。
- AI 可选：保留。
- GUI/CLI 共享业务逻辑：保留。

### 12.2 必须调整的内容

- Core 拆成 Domain/Application/Node Adapters；
- CLI 数据目录；
- 报告关联 immutable analysis run/ref snapshot；
- refs 采集范围；
- merge 证据和目标作者提交的采集分离；
- patch-id 语义降级；
- project/repository 关联模型；
- AGENTS 作用域和继承；
- 项目迁移检测边界；
- SQLite 驱动、并发和备份策略；
- Evidence 持久化结构。

### 12.3 产品优先级

第一阶段不要开发 AI 主题总结。先证明确定性采集正确。

TraceSpec 最有价值的竞争力不是“接了 Ollama”，而是：

1. 它知道每个项目有哪些规范文件，以及规范如何影响目录；
2. 它能准确区分 Git 提交、补丁副本、分支可达和合入证据；
3. 它能把复杂的 Git 历史变成开发者看得懂、改得动、查得到证据的报告。

只要这三件事可靠，AI 就是增强器；如果这三件事不可靠，AI 只会把错误包装得更像正确答案。

---

## 13. 参考资料

以下为技术核查使用的官方或项目维护方资料，访问日期：2026-11-27。

- Electron Security：<https://www.electronjs.org/docs/latest/tutorial/security>
- Electron Process Model：<https://www.electronjs.org/docs/latest/tutorial/process-model>
- Electron Native Node Modules：<https://www.electronjs.org/docs/latest/tutorial/using-native-node-modules>
- Angular Releases：<https://angular.dev/reference/releases>
- Angular Version Compatibility：<https://angular.dev/reference/versions>
- Chokidar README：<https://github.com/paulmillr/chokidar>
- Git patch-id：<https://git-scm.com/docs/git-patch-id>
- Git merge-base：<https://git-scm.com/docs/git-merge-base>
- Git log：<https://git-scm.com/docs/git-log>
- SQLite WAL：<https://www.sqlite.org/wal.html>
- Node.js SQLite：<https://nodejs.org/api/sqlite.html>

