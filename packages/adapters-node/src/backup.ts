/**
 * 数据备份与恢复。
 *
 * 需求：用 SQLite VACUUM INTO 生成一致性快照（含已提交 WAL）；
 * 恢复前校验备份结构，禁止静默覆盖用户数据。
 */

import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { CURRENT_SCHEMA_VERSION } from './sqlite/migrations.js';

/** 备份结果。 */
export interface BackupResult {
  readonly bytes: number;
  readonly path: string;
}

/** 生成一致性备份；目标文件已存在时拒绝覆盖。 */
export function backupDatabase(databasePath: string, destination: string): BackupResult {
  if (!fs.existsSync(databasePath)) {
    throw new Error('DATABASE_NOT_FOUND');
  }
  if (fs.existsSync(destination)) {
    throw new Error('BACKUP_TARGET_EXISTS');
  }
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const source = new Database(databasePath, { readonly: true });
  try {
    source.exec(`VACUUM INTO '${escapeSqlString(destination)}'`);
  } finally {
    source.close();
  }
  return { bytes: fs.statSync(destination).size, path: destination };
}

/** 从备份恢复到目标数据库；默认拒绝覆盖，force 才允许。 */
export function restoreDatabase(source: string, target: string, force: boolean): void {
  if (!fs.existsSync(source)) {
    throw new Error('BACKUP_SOURCE_MISSING');
  }
  if (fs.existsSync(target) && !force) {
    throw new Error('RESTORE_TARGET_EXISTS');
  }
  const version = readBackupVersion(source);
  if (version !== CURRENT_SCHEMA_VERSION) {
    throw new Error(`BACKUP_SCHEMA_MISMATCH: ${String(version)}`);
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
  for (const suffix of ['-wal', '-shm']) {
    const sidecar = `${target}${suffix}`;
    if (fs.existsSync(sidecar)) {
      fs.rmSync(sidecar);
    }
  }
}

/** 读取备份的 schema 版本，结构损坏时返回 null。 */
function readBackupVersion(source: string): number | null {
  const db = new Database(source, { readonly: true });
  try {
    const row = db.prepare('SELECT MAX(version) AS version FROM schema_migrations').get() as
      | { version: number | null }
      | undefined;
    return row?.version ?? null;
  } catch {
    return null;
  } finally {
    db.close();
  }
}

/** SQL 字符串字面量转义。 */
function escapeSqlString(value: string): string {
  return value.replace(/'/g, "''");
}
