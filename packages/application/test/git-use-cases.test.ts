/** Git 用例测试：用假 Git 端口，不联网、不依赖本机 Git。 */
import { describe, expect, it } from 'vitest';
import type { ContributorProfile, GitAnalyzeConfig, GitUseCaseDependencies } from '../src/index.js';
import { analyzeRepository, inspectRepository } from '../src/git-use-cases.js';
import { createMemoryDeps } from './support/memory-deps.js';

function config(overrides: Partial<GitAnalyzeConfig> = {}): GitAnalyzeConfig {
  return {
    contributorProfileId: 'profile-1',
    dateEndExclusive: '2026-12-01T00:00:00+08:00',
    dateMode: 'author',
    dateStart: '2026-11-01T00:00:00+08:00',
    refScope: { includeLocalBranches: true, includeRemoteTracking: true, includeTags: false },
    repositoryId: 'repo-1',
    targetRefs: ['origin/main'],
    timezone: 'Asia/Shanghai',
    ...overrides,
  };
}

function depsWithGit(): GitUseCaseDependencies & { commits: readonly import('@tracespec/domain').GitCommitRecord[] } {
  const base = createMemoryDeps();
  const profile: ContributorProfile = {
    aliases: [{ confirmed: true, kind: 'email', value: 'user@example.com' }],
    displayName: 'user',
    id: 'profile-1',
  };
  const commits: import('@tracespec/domain').GitCommitRecord[] = [
    {
      additions: 10,
      authorDate: '2026-11-10T10:00:00+08:00',
      authorEmail: 'user@example.com',
      authorName: 'user',
      authorTz: '+0800',
      binaryFiles: 0,
      committerDate: '2026-11-10T10:00:00+08:00',
      committerEmail: 'user@example.com',
      committerName: 'user',
      committerTz: '+0800',
      deletions: 2,
      fileCount: 3,
      fullHash: 'aaa',
      id: 'r1:aaa',
      isMerge: false,
      message: 'feat: a',
      parents: ['000'],
      patchId: 'p1',
      repoId: 'repo-1',
    },
    {
      additions: 0,
      authorDate: '2026-11-11T10:00:00+08:00',
      authorEmail: 'other@example.com',
      authorName: 'other',
      authorTz: '+0800',
      binaryFiles: 0,
      committerDate: '2026-11-11T10:00:00+08:00',
      committerEmail: 'other@example.com',
      committerName: 'other',
      committerTz: '+0800',
      deletions: 0,
      fileCount: 0,
      fullHash: 'bbb',
      id: 'r1:bbb',
      isMerge: false,
      message: 'feat: b',
      parents: ['aaa'],
      patchId: null,
      repoId: 'repo-1',
    },
  ];
  return {
    ...base,
    analysis: {
      getRun: async () => null,
      listRuns: async () => [],
      saveRun: async () => undefined,
    },
    commits,
    contributors: {
      addProfile: async () => undefined,
      getProfile: async (id) => (id === profile.id ? profile : null),
      listProfiles: async () => [profile],
    },
    git: {
      collect: async () => ({
        commits,
        refs: [{ lastFetchAt: '2026-11-20T10:00:00+08:00', refName: 'origin/main', refType: 'remote_tracking', targetHash: 'aaa' }],
      }),
      detectEnvironment: async () => ({ executablePath: 'git', version: '2.46' }),
      detectRepository: async () => ({ canonicalGitDir: '/tmp/p/.git', repoType: 'normal', supported: true, worktreeRoot: '/tmp/p' }),
      isAncestor: async () => true,
      listRefAncestors: async () => ['aaa'],
    },
  };
}

describe('git use cases', () => {
  it('检测仓库返回明确类型', async () => {
    const deps = depsWithGit();
    const detected = await inspectRepository(deps, '/tmp/p');
    expect(detected.repoType).toBe('normal');
    expect(detected.supported).toBe(true);
  });

  it('路径不存在时返回不支持而不抛错', async () => {
    const deps = depsWithGit();
    const detected = await inspectRepository(deps, '/tmp/does-not-exist');
    expect(detected.supported).toBe(false);
  });

  it('只统计目标身份与时间范围内的提交', async () => {
    const deps = depsWithGit();
    const result = await analyzeRepository(deps, config(), '/tmp/p');
    expect(result.stats.originalCommits).toBe(1);
    expect(result.stats.addedLines).toBe(10);
    expect(result.commits).toHaveLength(1);
  });

  it('可达提交标记为 directly_reachable', async () => {
    const deps = depsWithGit();
    const result = await analyzeRepository(deps, config(), '/tmp/p');
    expect(result.mergeStatuses['aaa']).toBe('directly_reachable');
  });

  it('远程引用过期时标为 unknown', async () => {
    const deps = depsWithGit();
    deps.git.collect = async () => ({
      commits: deps.commits,
      refs: [{ lastFetchAt: null, refName: 'origin/main', refType: 'remote_tracking', targetHash: 'aaa' }],
    });
    const result = await analyzeRepository(deps, config(), '/tmp/p');
    expect(result.mergeStatuses['aaa']).toBe('unknown');
  });
});
