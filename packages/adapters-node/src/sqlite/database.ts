/**
 * SQLite 连接工厂。
 *
 * 需求：WAL 模式支持 GUI 与 CLI 并发读；外键开启；
 * 所有写入短事务，不在事务内执行 Git 或 AI。
 */

import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { migrate } from './migrations.js';

/** 打开或创建数据库并应用迁移。 */
export function openDatabase(databasePath: string, appliedAt: string): Database.Database {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  const db = new Database(databasePath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  migrate(db, appliedAt);
  return db;
}
