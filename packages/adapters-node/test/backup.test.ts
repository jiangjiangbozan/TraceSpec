/** 备份恢复单测：临时目录，不碰真实数据。 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { backupDatabase, restoreDatabase } from '../src/backup.js';
import { openDatabase } from '../src/sqlite/database.js';

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function tempRoot(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tracespec-backup-'));
  roots.push(root);
  return root;
}

describe('backup and restore', () => {
  it('生成一致性备份并拒绝覆盖已存在文件', () => {
    const root = tempRoot();
    const database = path.join(root, 'tracespec.db');
    openDatabase(database, '2026-11-28T00:00:00+08:00').close();
    const destination = path.join(root, 'backup.db');
    const result = backupDatabase(database, destination);
    expect(result.bytes).toBeGreaterThan(0);
    expect(() => backupDatabase(database, destination)).toThrow('BACKUP_TARGET_EXISTS');
  });

  it('目标存在时拒绝恢复，force 才覆盖', () => {
    const root = tempRoot();
    const source = path.join(root, 'backup.db');
    const target = path.join(root, 'tracespec.db');
    openDatabase(source, '2026-11-28T00:00:00+08:00').close();
    openDatabase(target, '2026-11-28T00:00:00+08:00').close();
    expect(() => restoreDatabase(source, target, false)).toThrow('RESTORE_TARGET_EXISTS');
    restoreDatabase(source, target, true);
    expect(fs.existsSync(target)).toBe(true);
  });

  it('结构不匹配的备份被拒绝', () => {
    const root = tempRoot();
    const source = path.join(root, 'broken.db');
    fs.writeFileSync(source, 'not a sqlite database');
    expect(() => restoreDatabase(source, path.join(root, 'target.db'), false)).toThrow('BACKUP_SCHEMA_MISMATCH');
  });
});
