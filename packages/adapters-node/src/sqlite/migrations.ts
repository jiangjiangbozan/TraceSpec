/**
 * SQLite 版本化迁移。
 *
 * 需求：结构变更走可重复执行的迁移脚本；失败时保持版本不变。
 * 这里只建阶段 1 所需的表，Git 相关表在阶段 2 追加新版本。
 */

import type Database from 'better-sqlite3';

/** 当前架构版本。 */
export const CURRENT_SCHEMA_VERSION = 3;

/** 为每个版本准备独立语句，避免手工改库。 */
const MIGRATIONS: readonly (readonly string[])[] = [
  [
    `CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      root_path TEXT NOT NULL,
      note TEXT,
      tags TEXT,
      status TEXT DEFAULT 'active',
      deleted_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status)`,
    `CREATE TABLE IF NOT EXISTS project_path_history (
      id TEXT PRIMARY KEY,
      project_id TEXT REFERENCES projects(id),
      path TEXT NOT NULL,
      detected_at TEXT NOT NULL,
      reason TEXT,
      confirmed INTEGER DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS workspace_roots (
      id TEXT PRIMARY KEY,
      path TEXT NOT NULL,
      fs_case_sensitive INTEGER,
      authorized_at TEXT NOT NULL,
      enabled INTEGER DEFAULT 1
    )`,
    `CREATE TABLE IF NOT EXISTS agent_files (
      id TEXT PRIMARY KEY,
      project_id TEXT REFERENCES projects(id),
      path TEXT NOT NULL,
      rel_path TEXT NOT NULL,
      file_name TEXT NOT NULL,
      raw_sha256 TEXT NOT NULL,
      normalized_sha256 TEXT NOT NULL,
      encoding TEXT,
      bom INTEGER,
      newline_style TEXT,
      size_bytes INTEGER,
      level TEXT,
      scope_root TEXT,
      "exists" INTEGER DEFAULT 1,
      excluded INTEGER DEFAULT 0,
      last_scan_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(project_id, path)
    )`,
    `CREATE TABLE IF NOT EXISTS agent_snapshots (
      id TEXT PRIMARY KEY,
      normalized_sha256 TEXT NOT NULL UNIQUE,
      raw_sha256 TEXT NOT NULL,
      content TEXT,
      encoding TEXT,
      bom INTEGER,
      newline_style TEXT,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS agent_file_versions (
      id TEXT PRIMARY KEY,
      file_id TEXT REFERENCES agent_files(id),
      snapshot_id TEXT REFERENCES agent_snapshots(id),
      captured_at TEXT NOT NULL,
      UNIQUE(file_id, snapshot_id)
    )`,
    `CREATE TABLE IF NOT EXISTS agent_scope_relationships (
      id TEXT PRIMARY KEY,
      project_id TEXT REFERENCES projects(id),
      parent_file_id TEXT REFERENCES agent_files(id),
      child_file_id TEXT REFERENCES agent_files(id),
      scope_path TEXT,
      relation TEXT,
      confidence TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS agent_scan_runs (
      id TEXT PRIMARY KEY,
      project_id TEXT REFERENCES projects(id),
      kind TEXT,
      started_at TEXT,
      finished_at TEXT,
      status TEXT,
      stats TEXT,
      errors TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS agent_file_events (
      id TEXT PRIMARY KEY,
      project_id TEXT REFERENCES projects(id),
      kind TEXT,
      path TEXT,
      old_path TEXT,
      new_path TEXT,
      confidence TEXT,
      detected_at TEXT,
      confirmed INTEGER DEFAULT 0
    )`,
  ],
  [
    `CREATE TABLE IF NOT EXISTS contributor_profiles (
      id TEXT PRIMARY KEY, display_name TEXT NOT NULL, created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS contributor_aliases (
      id TEXT PRIMARY KEY, profile_id TEXT REFERENCES contributor_profiles(id),
      kind TEXT, value TEXT NOT NULL, confirmed INTEGER DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS git_commits (
      id TEXT PRIMARY KEY, repo_id TEXT, full_hash TEXT NOT NULL, short_hash TEXT NOT NULL,
      author_name_raw TEXT, author_email_raw TEXT, author_date_raw TEXT, author_tz_raw TEXT,
      committer_name_raw TEXT, committer_email_raw TEXT, committer_date_raw TEXT, committer_tz_raw TEXT,
      message TEXT, parents TEXT, is_merge INTEGER DEFAULT 0,
      additions INTEGER DEFAULT 0, deletions INTEGER DEFAULT 0,
      file_count INTEGER DEFAULT 0, binary_files INTEGER DEFAULT 0, patch_id TEXT,
      collected_at TEXT NOT NULL, UNIQUE(repo_id, full_hash)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_commits_author ON git_commits(author_email_raw, author_date_raw)`,
    `CREATE INDEX IF NOT EXISTS idx_commits_patch ON git_commits(patch_id)`,
    `CREATE TABLE IF NOT EXISTS git_ref_snapshots (
      id TEXT PRIMARY KEY, ref_name TEXT NOT NULL, ref_type TEXT, target_hash TEXT NOT NULL,
      last_fetch_at TEXT, captured_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS analysis_runs (
      id TEXT PRIMARY KEY, scope_json TEXT NOT NULL, ref_snapshot_ids TEXT NOT NULL,
      config_json TEXT NOT NULL, result_json TEXT NOT NULL, started_at TEXT NOT NULL, finished_at TEXT NOT NULL
    )`,
  ],
  [
    `CREATE TABLE IF NOT EXISTS analysis_reports (
      id TEXT PRIMARY KEY, analysis_run_id TEXT REFERENCES analysis_runs(id),
      title TEXT NOT NULL, body_md TEXT, body_json TEXT, path_snapshots_json TEXT,
      status TEXT DEFAULT 'draft', created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS report_evidences (
      id TEXT PRIMARY KEY, analysis_run_id TEXT, report_id TEXT REFERENCES analysis_reports(id),
      kind TEXT NOT NULL, origin TEXT NOT NULL, claim_status TEXT NOT NULL,
      confidence TEXT, source_id TEXT, repo_id TEXT, commit_hash TEXT, ref_snapshot_id TEXT,
      file_path TEXT, line_start INTEGER, line_end INTEGER, collected_at TEXT, payload_json TEXT
    )`,
    `CREATE INDEX IF NOT EXISTS idx_evidence_report ON report_evidences(report_id)`,
    `CREATE TABLE IF NOT EXISTS report_themes (
      id TEXT PRIMARY KEY, report_id TEXT REFERENCES analysis_reports(id),
      title TEXT, summary TEXT, commit_ids TEXT, merge_status TEXT, evidence_ids TEXT, source TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS commit_annotations (
      id TEXT PRIMARY KEY, repo_id TEXT, commit_hash TEXT, field TEXT, value TEXT, updated_at TEXT,
      UNIQUE(repo_id, commit_hash, field)
    )`,
    `CREATE TABLE IF NOT EXISTS report_overrides (
      id TEXT PRIMARY KEY, report_id TEXT REFERENCES analysis_reports(id),
      target_type TEXT, target_id TEXT, field TEXT, value TEXT,
      UNIQUE(report_id, target_type, target_id, field)
    )`,
    `CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  ],
];

/** 读取当前 schema 版本。 */
function readVersion(db: Database.Database): number {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)`);
  const row = db.prepare('SELECT MAX(version) AS version FROM schema_migrations').get() as { version: number | null };
  return row.version ?? 0;
}

/** 顺序执行未应用的迁移，全部在当前事务内完成。 */
export function migrate(db: Database.Database, appliedAt: string): void {
  const current = readVersion(db);
  for (let version = current + 1; version <= CURRENT_SCHEMA_VERSION; version += 1) {
    const statements = MIGRATIONS[version - 1] ?? [];
    const apply = db.transaction(() => {
      for (const statement of statements) {
        db.exec(statement);
      }
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(version, appliedAt);
    });
    apply();
  }
}
