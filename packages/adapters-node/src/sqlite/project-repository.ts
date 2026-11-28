/**
 * 项目登记的 SQLite 仓储实现。
 *
 * 需求：软删除只用一个 status 标记；路径历史与项目数据保留；
 * 查询条件与 idx_projects_status 索引保持一致。
 */

import type Database from 'better-sqlite3';
import type {
  ProjectPathHistoryRecord,
  ProjectRecord,
  ProjectStatus,
  WorkspaceRootRecord,
} from '@tracespec/domain';
import type { ProjectRepositoryPort } from '@tracespec/application';

/** SQLite projects 表行。 */
type ProjectRow = Record<string, string | null>;

/** 字符串转项目状态，非法值不静默降级为 active。 */
function toStatus(value: string | null): ProjectStatus {
  if (value === 'deleted' || value === 'path_missing' || value === 'active') {
    return value;
  }
  throw new Error(`INVALID_PROJECT_STATUS: ${String(value)}`);
}

/** 行转领域记录。 */
function toProject(row: ProjectRow | undefined): ProjectRecord | null {
  if (row === undefined) {
    return null;
  }
  return {
    createdAt: row.created_at ?? '',
    deletedAt: row.deleted_at ?? null,
    id: row.id ?? '',
    lastScanAt: row.last_scan_at ?? null,
    name: row.name ?? '',
    note: row.note ?? '',
    rootPath: row.root_path ?? '',
    status: toStatus(row.status ?? null),
    tags: parseTags(row.tags ?? null),
    updatedAt: row.updated_at ?? '',
  };
}

/** 解析 JSON 标签列。 */
function parseTags(value: string | null): readonly string[] {
  if (value === null) {
    return [];
  }
  const parsed: unknown = JSON.parse(value);
  return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
}

/** 项目仓储。 */
export class SqliteProjectRepository implements ProjectRepositoryPort {
  constructor(private readonly db: Database.Database) {}

  async add(record: ProjectRecord): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO projects (id, name, root_path, note, tags, status, deleted_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        record.id,
        record.name,
        record.rootPath,
        record.note,
        JSON.stringify(record.tags),
        record.status,
        record.deletedAt,
        record.createdAt,
        record.updatedAt,
      );
  }

  async addPathHistory(record: ProjectPathHistoryRecord): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO project_path_history (id, project_id, path, detected_at, reason, confirmed)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(record.id, record.projectId, record.path, record.detectedAt, record.reason, record.confirmed ? 1 : 0);
  }

  async addWorkspaceRoot(record: WorkspaceRootRecord): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO workspace_roots (id, path, fs_case_sensitive, authorized_at, enabled)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(record.id, record.path, record.fsCaseSensitive ? 1 : 0, record.authorizedAt, record.enabled ? 1 : 0);
  }

  async get(id: string): Promise<ProjectRecord | null> {
    const row = this.db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as ProjectRow | undefined;
    return toProject(row);
  }

  async list(): Promise<readonly ProjectRecord[]> {
    const rows = this.db.prepare('SELECT * FROM projects ORDER BY updated_at DESC').all() as ProjectRow[];
    return rows.map((row) => toProject(row)).filter((item): item is ProjectRecord => item !== null);
  }

  async listPathHistory(projectId: string): Promise<readonly ProjectPathHistoryRecord[]> {
    const rows = this.db
      .prepare('SELECT * FROM project_path_history WHERE project_id = ? ORDER BY detected_at DESC')
      .all(projectId) as Array<{
      confirmed: number;
      detected_at: string;
      id: string;
      path: string;
      project_id: string;
      reason: string;
    }>;
    return rows.map((row) => ({
      confirmed: row.confirmed === 1,
      detectedAt: row.detected_at,
      id: row.id,
      path: row.path,
      projectId: row.project_id,
      reason: row.reason as ProjectPathHistoryRecord['reason'],
    }));
  }

  async listWorkspaceRoots(): Promise<readonly WorkspaceRootRecord[]> {
    const rows = this.db.prepare('SELECT * FROM workspace_roots WHERE enabled = 1').all() as Array<{
      authorized_at: string;
      enabled: number;
      fs_case_sensitive: number;
      id: string;
      path: string;
    }>;
    return rows.map((row) => ({
      authorizedAt: row.authorized_at,
      enabled: row.enabled === 1,
      fsCaseSensitive: row.fs_case_sensitive === 1,
      id: row.id,
      path: row.path,
    }));
  }

  async softDelete(id: string, now: string): Promise<void> {
    this.db
      .prepare("UPDATE projects SET status = 'deleted', deleted_at = ?, updated_at = ? WHERE id = ?")
      .run(now, now, id);
  }

  async update(record: ProjectRecord): Promise<void> {
    this.db
      .prepare(
        `UPDATE projects SET name = ?, root_path = ?, note = ?, tags = ?, status = ?, deleted_at = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        record.name,
        record.rootPath,
        record.note,
        JSON.stringify(record.tags),
        record.status,
        record.deletedAt,
        record.updatedAt,
        record.id,
      );
  }
}
