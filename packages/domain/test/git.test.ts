import { describe, expect, it } from 'vitest';
import {
  computeGitStats,
  isDirectlyReachable,
  isWithinDateRange,
  matchIdentity,
  resolveMergeStatus,
  selectCommitDate,
  type GitCommitRecord,
} from '../src/git.js';

function commit(overrides: Partial<GitCommitRecord> = {}): GitCommitRecord {
  return {
    additions: 10,
    authorDate: '2026-11-01T10:00:00+08:00',
    authorEmail: 'user@example.com',
    authorName: 'user',
    authorTz: '+0800',
    binaryFiles: 0,
    committerDate: '2026-11-02T10:00:00+08:00',
    committerEmail: 'user@example.com',
    committerName: 'user',
    committerTz: '+0800',
    deletions: 2,
    fileCount: 3,
    fullHash: 'aaa',
    id: 'r1:aaa',
    isMerge: false,
    message: 'feat: x',
    parents: ['000'],
    patchId: 'p1',
    repoId: 'r1',
    ...overrides,
  };
}

describe('git domain', () => {
  it('身份匹配按优先级且作者名需确认', () => {
    const profiles = [
      {
        id: 'a',
        aliases: [
          { confirmed: false, kind: 'email' as const, value: 'other@example.com' },
          { confirmed: true, kind: 'author_name' as const, value: 'user' },
        ],
      },
      { id: 'b', aliases: [{ confirmed: false, kind: 'author_name' as const, value: 'user' }] },
    ];
    expect(matchIdentity('user@example.com', 'nobody', profiles).rule).toBe('unmatched');
    expect(matchIdentity('other@example.com', 'user', profiles).profileId).toBe('a');
    expect(matchIdentity('', 'user', profiles).rule).toBe('confirmed_name');
  });

  it('时间口径可切换且区间为半开区间', () => {
    const item = commit();
    expect(selectCommitDate(item, 'author')).toBe(item.authorDate);
    expect(selectCommitDate(item, 'committer')).toBe(item.committerDate);
    expect(isWithinDateRange(item.authorDate, '2026-11-01T00:00:00+08:00', '2026-11-02T00:00:00+08:00')).toBe(true);
    expect(isWithinDateRange(item.authorDate, '2026-11-02T00:00:00+08:00', '2026-11-03T00:00:00+08:00')).toBe(false);
  });

  it('统计排除 merge 并识别补丁等价组', () => {
    const stats = computeGitStats([
      commit({ fullHash: 'a', id: '1', patchId: 'p1' }),
      commit({ fullHash: 'b', id: '2', patchId: 'p1' }),
      commit({ fullHash: 'c', id: '3', isMerge: true, patchId: null }),
    ]);
    expect(stats.originalCommits).toBe(2);
    expect(stats.mergeCommits).toBe(1);
    expect(stats.patchEquivalentGroups).toBe(1);
    expect(stats.suspectedDuplicates).toBe(1);
    expect(stats.addedLines).toBe(20);
  });

  it('合入状态分级：可达优先，过期引用为 unknown', () => {
    const ancestors = new Map([['origin/main', new Set(['a'])]]);
    const base = {
      ancestorsByRef: ancestors,
      commit: commit({ fullHash: 'a' }),
      hasMergeEvidence: false,
      hasPatchEquivalentOnTarget: false,
      refsStale: false,
      targetRefs: ['origin/main'],
    };
    expect(resolveMergeStatus(base)).toBe('directly_reachable');
    expect(resolveMergeStatus({ ...base, hasMergeEvidence: true, commit: commit({ fullHash: 'b' }) })).toBe('merge_commit_evidence');
    expect(resolveMergeStatus({ ...base, hasPatchEquivalentOnTarget: true, commit: commit({ fullHash: 'b' }) })).toBe('patch_equivalent_candidate');
    expect(resolveMergeStatus({ ...base, refsStale: true })).toBe('unknown');
    expect(resolveMergeStatus({ ...base, commit: commit({ fullHash: 'b' }) })).toBe('not_found_in_snapshot');
  });

  it('可达性检查基于引用祖先集合', () => {
    const ancestors = new Map([['origin/main', new Set(['x'])]]);
    expect(isDirectlyReachable('x', ancestors, ['origin/main'])).toBe(true);
    expect(isDirectlyReachable('y', ancestors, ['origin/main'])).toBe(false);
  });
});
