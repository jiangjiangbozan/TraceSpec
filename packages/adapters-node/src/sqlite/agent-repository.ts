/**
 * AGENTS 文件索引与快照的 SQLite 仓储。
 *
 * 需求：快照按归一化哈希去重；版本只追加；文件删除用 exists 标记，
 * 不物理删除历史。
 */

import type Database from 'better-sqlite3';
import type {
  AgentFileEventRecord,
  AgentFileRecord,
  AgentFileVersionRecord,
  AgentSnapshotRecord,
  AgentFileLevel,
} from '@tracespec/domain';
import type { AgentRepositoryPort, ScanRunRecord } from '@tracespec/application';

/** 文件行类型。 */
type FileRow = Record<string, string | number | null>;

/** 行转文件记录。 */
function toFile(row: FileRow | undefined): AgentFileRecord | null {
  if (row === undefined) {
    return null;
  }
  return {
    createdAt: String(row.created_at ?? ''),
    exists: row.exists === 1,
    excluded: row.excluded === 1,
    fileName: String(row.file_name ?? ''),
    id: String(row.id ?? ''),
    lastScanAt: row.last_scan_at === null ? null : String(row.last_scan_at),
    level: (row.level ?? 'nested') as AgentFileLevel,
    normalizedSha256: String(row.normalized_sha256 ?? ''),
    path: String(row.path ?? ''),
    projectId: String(row.project_id ?? ''),
    rawSha256: String(row.raw_sha256 ?? ''),
    relPath: String(row.rel_path ?? ''),
    scopeRoot: String(row.scope_root ?? ''),
    sizeBytes: Number(row.size_bytes ?? 0),
    updatedAt: String(row.updated_at ?? ''),
  };
}

/** 行转快照记录。 */
function toSnapshot(row: FileRow | undefined): AgentSnapshotRecord | null {
  if (row === undefined) {
    return null;
  }
  return {
    bom: row.bom === 1,
    content: String(row.content ?? ''),
    createdAt: String(row.created_at ?? ''),
    encoding: String(row.encoding ?? ''),
    id: String(row.id ?? ''),
    newlineStyle: String(row.newline_style ?? ''),
    normalizedSha256: String(row.normalized_sha256 ?? ''),
    rawSha256: String(row.raw_sha256 ?? ''),
  };
}

/** AGENTS 仓储。 */
export class SqliteAgentRepository implements AgentRepositoryPort {
  constructor(private readonly db: Database.Database) {}

  async addEvent(event: AgentFileEventRecord): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO agent_file_events (id, project_id, kind, path, old_path, new_path, confidence, detected_at, confirmed)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      )
      .run(event.id, event.projectId, event.kind, event.path, event.oldPath, event.newPath, event.confidence, event.detectedAt);
  }

  async addFile(record: AgentFileRecord): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO agent_files
          (id, project_id, path, rel_path, file_name, raw_sha256, normalized_sha256, encoding, bom, newline_style,
           size_bytes, level, scope_root, "exists", excluded, last_scan_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        record.id,
        record.projectId,
        record.path,
        record.relPath,
        record.fileName,
        record.rawSha256,
        record.normalizedSha256,
        null,
        record.exists ? 1 : 0,
        null,
        record.sizeBytes,
        record.level,
        record.scopeRoot,
        record.exists ? 1 : 0,
        record.excluded ? 1 : 0,
        record.lastScanAt,
        record.createdAt,
        record.updatedAt,
      );
  }

  async addScanRun(record: ScanRunRecord): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO agent_scan_runs (id, project_id, kind, started_at, finished_at, status, stats, errors)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(record.id, record.projectId, record.kind, record.startedAt, record.finishedAt, record.status, record.stats, record.errors);
  }

  async addSnapshot(record: AgentSnapshotRecord): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO agent_snapshots (id, normalized_sha256, raw_sha256, content, encoding, bom, newline_style, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(record.id, record.normalizedSha256, record.rawSha256, record.content, record.encoding, record.bom ? 1 : 0, record.newlineStyle, record.createdAt);
  }

  async addVersion(record: AgentFileVersionRecord): Promise<void> {
    this.db
      .prepare('INSERT OR IGNORE INTO agent_file_versions (id, file_id, snapshot_id, captured_at) VALUES (?, ?, ?, ?)')
      .run(record.id, record.fileId, record.snapshotId, record.capturedAt);
  }

  async getFile(id: string): Promise<AgentFileRecord | null> {
    const row = this.db.prepare('SELECT * FROM agent_files WHERE id = ?').get(id) as FileRow | undefined;
    return toFile(row);
  }

  async getFileByPath(projectId: string, path: string): Promise<AgentFileRecord | null> {
    const row = this.db
      .prepare('SELECT * FROM agent_files WHERE project_id = ? AND path = ?')
      .get(projectId, path) as FileRow | undefined;
    return toFile(row);
  }

  async getSnapshot(normalizedSha256: string): Promise<AgentSnapshotRecord | null> {
    const row = this.db
      .prepare('SELECT * FROM agent_snapshots WHERE normalized_sha256 = ?')
      .get(normalizedSha256) as FileRow | undefined;
    return toSnapshot(row);
  }

  async listEvents(projectId: string): Promise<readonly AgentFileEventRecord[]> {
    const rows = this.db
      .prepare('SELECT * FROM agent_file_events WHERE project_id = ? ORDER BY detected_at DESC')
      .all(projectId) as FileRow[];
    return rows.map((row) => ({
      confidence: (row.confidence === 'high' || row.confidence === 'low') ? row.confidence : null,
      detectedAt: String(row.detected_at),
      id: String(row.id),
      kind: String(row.kind) as AgentFileEventRecord['kind'],
      newPath: row.new_path === null ? null : String(row.new_path),
      oldPath: row.old_path === null ? null : String(row.old_path),
      path: String(row.path),
      projectId: String(row.project_id),
    }));
  }

  async listFiles(projectId: string): Promise<readonly AgentFileRecord[]> {
    const rows = this.db
      .prepare('SELECT * FROM agent_files WHERE project_id = ? ORDER BY rel_path')
      .all(projectId) as FileRow[];
    return rows.map((row) => toFile(row)).filter((item): item is AgentFileRecord => item !== null);
  }

  async listVersions(fileId: string): Promise<readonly AgentSnapshotRecord[]> {
    const rows = this.db
      .prepare(
        `SELECT s.* FROM agent_snapshots s
         JOIN agent_file_versions v ON v.snapshot_id = s.id
         WHERE v.file_id = ? ORDER BY v.captured_at DESC`,
      )
      .all(fileId) as FileRow[];
    return rows.map((row) => toSnapshot(row)).filter((item): item is AgentSnapshotRecord => item !== null);
  }

  async updateFile(record: AgentFileRecord): Promise<void> {
    this.db
      .prepare(
        `UPDATE agent_files SET "exists" = ?, last_scan_at = ?, raw_sha256 = ?, normalized_sha256 = ?,
         size_bytes = ?, updated_at = ? WHERE id = ?`,
      )
      .run(record.exists ? 1 : 0, record.lastScanAt, record.rawSha256, record.normalizedSha256, record.sizeBytes, record.updatedAt, record.id);
  }
}
