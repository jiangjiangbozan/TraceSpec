/**
 * 应用层端口定义。
 *
 * 需求：业务用例不依赖 Electron、SQLite、chokidar 或 Node API；
 * 所有外部能力通过端口注入，便于独立测试与将来替换宿主。
 */

import type {
  AgentFileEventRecord,
  AgentFileRecord,
  AgentFileVersionRecord,
  AgentSnapshotRecord,
  FileFingerprint,
  ProjectPathHistoryRecord,
  ProjectRecord,
  WorkspaceRootRecord,
} from '@tracespec/domain';

/** 扫描候选文件。 */
export interface ScannedFile {
  readonly absolutePath: string;
  readonly fileName: string;
  readonly fingerprint: FileFingerprint;
  readonly relPath: string;
}

/** 文件系统能力端口。 */
export interface FileSystemPort {
  /** 递归发现 AGENTS 文件；排除规则由用例传入。 */
  discover(rootPath: string, excludedDirectories: readonly string[]): Promise<readonly ScannedFile[]>;
  /** 读取文件内容（UTF-8）。 */
  readText(absolutePath: string): Promise<string>;
  /** 写入文件内容（UTF-8）。 */
  writeText(absolutePath: string, content: string): Promise<void>;
  /** 判断路径是否存在且为目录。 */
  isDirectory(path: string): Promise<boolean>;
}

/** 文件监听端口。 */
export interface WatchPort {
  /** 监听多个项目根；返回异步取消监听函数。 */
  watch(roots: readonly string[], onChange: (path: string) => void): Promise<() => Promise<void>>;
}

/** 项目仓储端口。 */
export interface ProjectRepositoryPort {
  add(record: ProjectRecord): Promise<void>;
  addPathHistory(record: ProjectPathHistoryRecord): Promise<void>;
  get(id: string): Promise<ProjectRecord | null>;
  list(): Promise<readonly ProjectRecord[]>;
  listPathHistory(projectId: string): Promise<readonly ProjectPathHistoryRecord[]>;
  softDelete(id: string, now: string): Promise<void>;
  update(record: ProjectRecord): Promise<void>;
  addWorkspaceRoot(record: WorkspaceRootRecord): Promise<void>;
  listWorkspaceRoots(): Promise<readonly WorkspaceRootRecord[]>;
}

/** AGENTS 文件仓储端口。 */
export interface AgentRepositoryPort {
  addEvent(event: AgentFileEventRecord): Promise<void>;
  addFile(record: AgentFileRecord): Promise<void>;
  addScanRun(record: ScanRunRecord): Promise<void>;
  addSnapshot(record: AgentSnapshotRecord): Promise<void>;
  addVersion(record: AgentFileVersionRecord): Promise<void>;
  getFile(id: string): Promise<AgentFileRecord | null>;
  getFileByPath(projectId: string, path: string): Promise<AgentFileRecord | null>;
  getSnapshot(normalizedSha256: string): Promise<AgentSnapshotRecord | null>;
  listEvents(projectId: string): Promise<readonly AgentFileEventRecord[]>;
  listFiles(projectId: string): Promise<readonly AgentFileRecord[]>;
  listVersions(fileId: string): Promise<readonly AgentSnapshotRecord[]>;
  updateFile(record: AgentFileRecord): Promise<void>;
}

/** 扫描运行记录。 */
export interface ScanRunRecord {
  readonly errors: string;
  readonly finishedAt: string;
  readonly id: string;
  readonly kind: string;
  readonly projectId: string;
  readonly startedAt: string;
  readonly stats: string;
  readonly status: string;
}

/** 时钟端口：所有时间写入都必须经此端口，统一业务时区。 */
export interface ClockPort {
  now(): string;
}

/** 标识生成端口。 */
export interface IdGeneratorPort {
  next(): string;
}
