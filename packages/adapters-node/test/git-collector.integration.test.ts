/** 真实 Git 采集集成测试：在临时目录建 fixture，不碰用户真实仓库。 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SpawnGitPort } from '../src/git/executor.js';

describe('SpawnGitPort integration', () => {
  let root = '';

  beforeAll(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'tracespec-fixture-'));
    const git = (args: readonly string[], env: Record<string, string> = {}): void => {
      execFileSync('git', [...args], { cwd: root, env: { ...process.env, ...env }, stdio: 'ignore' });
    };
    git(['init', '-q', '-b', 'main']);
    git(['config', 'user.email', 'fixture@example.com']);
    git(['config', 'user.name', 'Fixture']);
    fs.writeFileSync(path.join(root, 'a.txt'), 'line1\n');
    git(['add', 'a.txt']);
    git(['commit', '-q', '-m', 'feat: first'], dateEnv('2026-11-10T10:00:00+08:00'));
    fs.writeFileSync(path.join(root, 'a.txt'), 'line1\nline2\n');
    git(['add', 'a.txt']);
    git(['commit', '-q', '-m', 'feat: second'], dateEnv('2026-11-11T10:00:00+08:00'));
  });

  afterAll(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('采集真实仓库的提交与增删行', async () => {
    const port = new SpawnGitPort('git');
    const collection = await port.collect(root, {
      includeLocalBranches: true,
      includeRemoteTracking: false,
      includeTags: false,
    });
    expect(collection.refs.length).toBeGreaterThanOrEqual(1);
    expect(collection.commits).toHaveLength(2);
    expect(collection.commits.every((commit) => commit.additions > 0)).toBe(true);
    expect(collection.commits.some((commit) => commit.message === 'feat: second')).toBe(true);
  });
});

/** 构造确定的提交日期环境变量。 */
function dateEnv(iso: string): Record<string, string> {
  return { GIT_AUTHOR_DATE: iso, GIT_COMMITTER_DATE: iso };
}
