/** 测试替身：内存仓储与虚拟文件系统，不读写用户真实状态。 */
import type {
  AgentFileEventRecord,
  AgentFileRecord,
  AgentFileVersionRecord,
  AgentSnapshotRecord,
  ProjectPathHistoryRecord,
  ProjectRecord,
  WorkspaceRootRecord,
} from '@tracespec/domain';
import type {
  AgentRepositoryPort,
  AgentUseCaseDependencies,
  ClockPort,
  FileSystemPort,
  IdGeneratorPort,
  ProjectRepositoryPort,
  ProjectUseCaseDependencies,
  ScanRunRecord,
  ScannedFile,
} from '../../src/index.js';

class MemoryClock implements ClockPort {
  now(): string {
    return '2026-11-27T12:00:00+08:00';
  }
}

class MemoryIds implements IdGeneratorPort {
  private counter = 0;

  next(): string {
    this.counter += 1;
    return `id-${this.counter}`;
  }
}

class MemoryFileSystem implements FileSystemPort {
  readonly existingPaths = new Set<string>(['/tmp/p']);

  async discover(): Promise<readonly ScannedFile[]> {
    return [];
  }

  async isDirectory(path: string): Promise<boolean> {
    return this.existingPaths.has(path);
  }

  async readText(_absolutePath: string): Promise<string> {
    return '';
  }

  async writeText(_absolutePath: string, _content: string): Promise<void> {
    return undefined;
  }
}

class MemoryProjects implements ProjectRepositoryPort {
  readonly history: ProjectPathHistoryRecord[] = [];
  readonly records = new Map<string, ProjectRecord>();
  readonly roots: WorkspaceRootRecord[] = [];

  async add(record: ProjectRecord): Promise<void> {
    this.records.set(record.id, record);
  }

  async addPathHistory(record: ProjectPathHistoryRecord): Promise<void> {
    this.history.push(record);
  }

  async addWorkspaceRoot(record: WorkspaceRootRecord): Promise<void> {
    this.roots.push(record);
  }

  async get(id: string): Promise<ProjectRecord | null> {
    return this.records.get(id) ?? null;
  }

  async list(): Promise<readonly ProjectRecord[]> {
    return [...this.records.values()];
  }

  async listPathHistory(projectId: string): Promise<readonly ProjectPathHistoryRecord[]> {
    return this.history.filter((item) => item.projectId === projectId);
  }

  async listWorkspaceRoots(): Promise<readonly WorkspaceRootRecord[]> {
    return this.roots;
  }

  async softDelete(id: string, now: string): Promise<void> {
    const record = this.records.get(id);
    if (record === undefined) {
      throw new Error('PROJECT_NOT_FOUND');
    }
    this.records.set(id, { ...record, deletedAt: now, status: 'deleted', updatedAt: now });
  }

  async update(record: ProjectRecord): Promise<void> {
    this.records.set(record.id, record);
  }
}

class MemoryAgents implements AgentRepositoryPort {
  readonly events: AgentFileEventRecord[] = [];
  readonly files: AgentFileRecord[] = [];
  readonly runs: ScanRunRecord[] = [];
  readonly snapshots: AgentSnapshotRecord[] = [];
  readonly versions: AgentFileVersionRecord[] = [];

  async addEvent(event: AgentFileEventRecord): Promise<void> {
    this.events.push(event);
  }

  async addFile(record: AgentFileRecord): Promise<void> {
    this.files.push(record);
  }

  async addScanRun(record: ScanRunRecord): Promise<void> {
    this.runs.push(record);
  }

  async addSnapshot(record: AgentSnapshotRecord): Promise<void> {
    this.snapshots.push(record);
  }

  async addVersion(record: AgentFileVersionRecord): Promise<void> {
    this.versions.push(record);
  }

  async getFile(id: string): Promise<AgentFileRecord | null> {
    return this.files.find((file) => file.id === id) ?? null;
  }

  async getFileByPath(projectId: string, path: string): Promise<AgentFileRecord | null> {
    return this.files.find((file) => file.projectId === projectId && file.path === path) ?? null;
  }

  async getSnapshot(normalizedSha256: string): Promise<AgentSnapshotRecord | null> {
    return this.snapshots.find((snapshot) => snapshot.normalizedSha256 === normalizedSha256) ?? null;
  }

  async listEvents(projectId: string): Promise<readonly AgentFileEventRecord[]> {
    return this.events.filter((event) => event.projectId === projectId);
  }

  async listFiles(projectId: string): Promise<readonly AgentFileRecord[]> {
    return this.files.filter((file) => file.projectId === projectId);
  }

  async listVersions(fileId: string): Promise<readonly AgentSnapshotRecord[]> {
    return this.versions
      .filter((version) => version.fileId === fileId)
      .map((version) => this.snapshots.find((snapshot) => snapshot.id === version.snapshotId))
      .filter((snapshot): snapshot is AgentSnapshotRecord => snapshot !== undefined);
  }

  async updateFile(record: AgentFileRecord): Promise<void> {
    const index = this.files.findIndex((file) => file.id === record.id);
    if (index === -1) {
      throw new Error('AGENT_FILE_NOT_FOUND');
    }
    this.files[index] = record;
  }
}

/** 创建一组隔离的内存依赖。 */
export function createMemoryDeps(): AgentUseCaseDependencies & ProjectUseCaseDependencies & {
  agents: MemoryAgents;
  clock: MemoryClock;
  fileSystem: MemoryFileSystem;
  ids: MemoryIds;
  projects: MemoryProjects;
} {
  return {
    agents: new MemoryAgents(),
    clock: new MemoryClock(),
    excludedDirectories: ['node_modules'],
    fileSystem: new MemoryFileSystem(),
    ids: new MemoryIds(),
    projects: new MemoryProjects(),
  };
}
