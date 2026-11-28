/** Git 数据仓储：分析运行与贡献者档案。 */
import type Database from 'better-sqlite3';
import type { AnalysisRepositoryPort, ClockPort, ContributorProfile, ContributorRepositoryPort } from '@tracespec/application';

/** 分析运行仓储。 */
export class SqliteAnalysisRepository implements AnalysisRepositoryPort {
  constructor(private readonly db: Database.Database) {}

  async saveRun(record: {
    readonly config: string;
    readonly id: string;
    readonly result: string;
    readonly snapshotIds: readonly string[];
    readonly startedAt: string;
    readonly finishedAt: string;
  }): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO analysis_runs (id, scope_json, ref_snapshot_ids, config_json, result_json, started_at, finished_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(record.id, '{}', JSON.stringify(record.snapshotIds), record.config, record.result, record.startedAt, record.finishedAt);
  }

  async getRun(id: string): Promise<{ config: string; id: string; result: string } | null> {
    const row = this.db.prepare('SELECT * FROM analysis_runs WHERE id = ?').get(id) as
      | { config_json: string; id: string; result_json: string }
      | undefined;
    return row === undefined ? null : { config: row.config_json, id: row.id, result: row.result_json };
  }

  async listRuns(): Promise<readonly { id: string; config: string; result: string; finishedAt: string }[]> {
    const rows = this.db.prepare('SELECT * FROM analysis_runs ORDER BY finished_at DESC').all() as Array<{
      config_json: string;
      finished_at: string;
      id: string;
      result_json: string;
    }>;
    return rows.map((row) => ({
      config: row.config_json,
      finishedAt: row.finished_at,
      id: row.id,
      result: row.result_json,
    }));
  }
}

/** 贡献者仓储。 */
export class SqliteContributorRepository implements ContributorRepositoryPort {
  constructor(private readonly db: Database.Database, private readonly clock: ClockPort) {}

  async addProfile(profile: ContributorProfile): Promise<void> {
    this.db
      .prepare('INSERT INTO contributor_profiles (id, display_name, created_at) VALUES (?, ?, ?)')
      .run(profile.id, profile.displayName, this.clock.now());
  }

  async getProfile(id: string): Promise<ContributorProfile | null> {
    const row = this.db.prepare('SELECT id, display_name FROM contributor_profiles WHERE id = ?').get(id) as
      | { display_name: string; id: string }
      | undefined;
    if (row === undefined) {
      return null;
    }
    const aliases = this.db
      .prepare('SELECT confirmed, kind, value FROM contributor_aliases WHERE profile_id = ?')
      .all(id) as Array<{ confirmed: number; kind: string; value: string }>;
    return {
      aliases: aliases.map((alias) => ({
        confirmed: alias.confirmed === 1,
        kind: alias.kind as ContributorProfile['aliases'][number]['kind'],
        value: alias.value,
      })),
      displayName: row.display_name,
      id: row.id,
    };
  }

  async listProfiles(): Promise<readonly ContributorProfile[]> {
    const rows = this.db.prepare('SELECT id FROM contributor_profiles').all() as Array<{ id: string }>;
    const profiles = await Promise.all(rows.map((row) => this.getProfile(row.id)));
    return profiles.filter((item: ContributorProfile | null): item is ContributorProfile => item !== null);
  }
}
