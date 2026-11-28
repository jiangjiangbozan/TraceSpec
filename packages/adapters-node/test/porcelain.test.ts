/** Git porcelain 解析单测：用固定的命令输出样本，不依赖本机 Git。 */
import { describe, expect, it } from 'vitest';
import { parseGitLogNumstat, parseRepositoryDetection } from '../src/git/porcelain.js';

const FIELDS = ['hash1', 'parent0', 'Author', 'a@example.com', '2026-11-10T10:00:00+08:00', '2026-11-10 10:00:00 +0800', 'Committer', 'c@example.com', '2026-11-10T10:00:00+08:00', '2026-11-10 10:00:00 +0800', 'feat: first'];

describe('porcelain', () => {
  it('解析工作树检测', () => {
    expect(parseRepositoryDetection('true', '/tmp/p').supported).toBe(true);
    expect(parseRepositoryDetection('false', '/tmp/p').supported).toBe(false);
  });

  it('解析 NUL 分隔元数据与 numstat 行', () => {
    const stdout = `${FIELDS.join('\0')}\n1\t1\ta.txt\n\n`;
    const commits = parseGitLogNumstat(stdout);
    expect(commits).toHaveLength(1);
    expect(commits[0]?.fullHash).toBe('hash1');
    expect(commits[0]?.additions).toBe(1);
    expect(commits[0]?.deletions).toBe(1);
    expect(commits[0]?.fileCount).toBe(1);
  });

  it('多个提交分别累计增删行', () => {
    const second = [...FIELDS];
    second[0] = 'hash2';
    second[1] = 'hash1';
    second[10] = 'feat: second';
    const stdout = `${FIELDS.join('\0')}\n1\t1\ta.txt\n${second.join('\0')}\n2\t0\tb.txt\n-\t-\timage.png\n`;
    const commits = parseGitLogNumstat(stdout);
    expect(commits).toHaveLength(2);
    expect(commits[0]?.additions).toBe(1);
    expect(commits[1]?.additions).toBe(2);
    expect(commits[1]?.binaryFiles).toBe(1);
    expect(commits[1]?.isMerge).toBe(false);
  });

  it('忽略不完整元数据与空行', () => {
    expect(parseGitLogNumstat('incomplete\n\n')).toHaveLength(0);
  });
});
