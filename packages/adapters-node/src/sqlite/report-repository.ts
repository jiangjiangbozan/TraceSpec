/** 报告与证据的 SQLite 仓储。 */
import type Database from 'better-sqlite3';
import type {
  ClaimStatus,
  CommitAnnotation,
  EvidenceRecord,
  ReportOverride,
  ReportStatus,
  ThemeRecord,
  ThemeSource,
} from '@tracespec/domain';
import type { IdGeneratorPort, ReportRecord, ReportRepositoryPort } from '@tracespec/application';

/** SQLite 行类型。 */
type Row = Record<string, string | number | null>;

/** 报告行转领域记录。 */
function toReport(row: Row | undefined): ReportRecord | null {
  if (row === undefined) {
    return null;
  }
  return {
    analysisRunId: String(row.analysis_run_id ?? ''),
    bodyJson: String(row.body_json ?? ''),
    bodyMd: String(row.body_md ?? ''),
    createdAt: String(row.created_at ?? ''),
    id: String(row.id ?? ''),
    pathSnapshotsJson: String(row.path_snapshots_json ?? ''),
    status: toStatus(row.status ?? null),
    title: String(row.title ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  };
}

/** 状态字符串转类型，非法值不静默降级。 */
function toStatus(value: string | number | null): ReportStatus {
  if (value === 'draft' || value === 'confirmed' || value === 'superseded') {
    return value;
  }
  throw new Error(`INVALID_REPORT_STATUS: ${String(value)}`);
}

/** 字符串转主张状态，非法值不静默降级。 */
function toClaimStatus(value: string | number | null): ClaimStatus {
  if (value === 'fact' || value === 'inferred' || value === 'user_claim') {
    return value;
  }
  throw new Error(`INVALID_CLAIM_STATUS: ${String(value)}`);
}

/** 证据行转领域记录。 */
function toEvidence(row: Row): EvidenceRecord {
  return {
    claimStatus: toClaimStatus(row.claim_status ?? null),
    collectedAt: String(row.collected_at ?? ''),
    commitHash: row.commit_hash === null ? null : String(row.commit_hash),
    confidence: row.confidence === null ? null : String(row.confidence),
    filePath: row.file_path === null ? null : String(row.file_path),
    id: String(row.id),
    kind: String(row.kind),
    lineEnd: row.line_end === null ? null : Number(row.line_end),
    lineStart: row.line_start === null ? null : Number(row.line_start),
    origin: String(row.origin),
    payload: String(row.payload_json ?? '{}'),
    refSnapshotId: row.ref_snapshot_id === null ? null : String(row.ref_snapshot_id),
    repoId: row.repo_id === null ? null : String(row.repo_id),
    reportId: row.report_id === null ? null : String(row.report_id),
    sourceId: row.source_id === null ? null : String(row.source_id),
  };
}

/** 字符串转主题来源。 */
function toThemeSource(value: string | number | null): ThemeSource {
  if (value === 'rule' || value === 'user') {
    return value;
  }
  throw new Error(`INVALID_THEME_SOURCE: ${String(value)}`);
}

/** JSON 数组列解析。 */
function parseIds(value: string | number | null): readonly string[] {
  if (value === null) {
    return [];
  }
  const parsed: unknown = JSON.parse(String(value));
  return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
}

/** 报告仓储。 */
export class SqliteReportRepository implements ReportRepositoryPort {
  constructor(private readonly db: Database.Database, private readonly ids: IdGeneratorPort) {}

  async addEvidence(items: readonly EvidenceRecord[]): Promise<void> {
    const statement = this.db.prepare(
      `INSERT INTO report_evidences
        (id, analysis_run_id, report_id, kind, origin, claim_status, confidence, source_id, repo_id,
         commit_hash, ref_snapshot_id, file_path, line_start, line_end, collected_at, payload_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const item of items) {
      statement.run(
        item.id, '', item.reportId, item.kind, item.origin, item.claimStatus, item.confidence,
        item.sourceId, item.repoId, item.commitHash, item.refSnapshotId, item.filePath,
        item.lineStart, item.lineEnd, item.collectedAt, item.payload,
      );
    }
  }

  async addReport(report: ReportRecord): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO analysis_reports
          (id, analysis_run_id, title, body_md, body_json, path_snapshots_json, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(report.id, report.analysisRunId, report.title, report.bodyMd, report.bodyJson, report.pathSnapshotsJson, report.status, report.createdAt, report.updatedAt);
  }

  async addThemes(items: readonly ThemeRecord[]): Promise<void> {
    const statement = this.db.prepare(
      `INSERT INTO report_themes (id, report_id, title, summary, commit_ids, merge_status, evidence_ids, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const item of items) {
      statement.run(item.id, item.reportId, item.title, item.summary, JSON.stringify(item.commitIds), item.mergeStatus, JSON.stringify(item.evidenceIds), item.source);
    }
  }

  async getReport(id: string): Promise<ReportRecord | null> {
    const row = this.db.prepare('SELECT * FROM analysis_reports WHERE id = ?').get(id) as Row | undefined;
    return toReport(row);
  }

  async listAnnotations(): Promise<readonly CommitAnnotation[]> {
    const rows = this.db.prepare('SELECT * FROM commit_annotations ORDER BY updated_at DESC').all() as Row[];
    return rows.map((row) => ({
      commitHash: String(row.commit_hash),
      field: String(row.field),
      repoId: String(row.repo_id),
      updatedAt: String(row.updated_at),
      value: String(row.value),
    }));
  }

  async listEvidence(reportId: string): Promise<readonly EvidenceRecord[]> {
    const rows = this.db.prepare('SELECT * FROM report_evidences WHERE report_id = ?').all(reportId) as Row[];
    return rows.map(toEvidence);
  }

  async listReports(): Promise<readonly ReportRecord[]> {
    const rows = this.db.prepare('SELECT * FROM analysis_reports ORDER BY created_at DESC').all() as Row[];
    return rows.map((row) => toReport(row)).filter((item): item is ReportRecord => item !== null);
  }

  async listThemes(reportId: string): Promise<readonly ThemeRecord[]> {
    const rows = this.db.prepare('SELECT * FROM report_themes WHERE report_id = ?').all(reportId) as Row[];
    return rows.map((row) => ({
      commitIds: parseIds(row.commit_ids ?? null),
      evidenceIds: parseIds(row.evidence_ids ?? null),
      id: String(row.id),
      mergeStatus: String(row.merge_status ?? 'unknown'),
      reportId: String(row.report_id ?? ''),
      source: toThemeSource(row.source ?? null),
      summary: String(row.summary ?? ''),
      title: String(row.title ?? ''),
    }));
  }

  async saveAnnotation(annotation: CommitAnnotation): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO commit_annotations (id, repo_id, commit_hash, field, value, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(repo_id, commit_hash, field) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .run(this.ids.next(), annotation.repoId, annotation.commitHash, annotation.field, annotation.value, annotation.updatedAt);
  }

  async saveOverride(override: ReportOverride): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO report_overrides (id, report_id, target_type, target_id, field, value)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(override.id, override.reportId, override.targetType, override.targetId, override.field, override.value);
  }
}
