/**
 * Git 确定性分析用例。
 *
 * 需求：不依赖 AI；原始统计与补丁等价候选并存；
 * 合入状态分级；分析结果绑定不可变运行配置与引用快照。
 */

import {
  computeGitStats,
  isWithinDateRange,
  matchIdentity,
  resolveMergeStatus,
  selectCommitDate,
  type GitCommitRecord,
  type MergeStatus,
} from '@tracespec/domain';
import type {
  AnalysisRepositoryPort,
  ClockPort,
  ContributorRepositoryPort,
  GitAnalyzeConfig,
  GitAnalysisResult,
  GitEnvironment,
  GitPort,
  GitCollection,
  IdGeneratorPort,
  MatchedCommit,
  RepositoryDetection,
} from './git-ports.js';
import type { FileSystemPort } from './ports.js';

/** Git 用例依赖。 */
export interface GitUseCaseDependencies {
  readonly analysis: AnalysisRepositoryPort;
  readonly clock: ClockPort;
  readonly contributors: ContributorRepositoryPort;
  readonly fileSystem: FileSystemPort;
  readonly git: GitPort;
  readonly ids: IdGeneratorPort;
}

/** 检测 Git 环境。 */
export async function inspectGitEnvironment(deps: GitUseCaseDependencies): Promise<GitEnvironment> {
  return deps.git.detectEnvironment();
}

/** 检测仓库；路径无效时显式返回不支持，不把 spawn ENOENT 抛成加载失败。 */
export async function inspectRepository(
  deps: GitUseCaseDependencies,
  workdir: string,
): Promise<RepositoryDetection> {
  if (!(await deps.fileSystem.isDirectory(workdir))) {
    return { canonicalGitDir: '', repoType: 'bare', supported: false, worktreeRoot: workdir };
  }
  return deps.git.detectRepository(workdir);
}

/** 列出贡献者档案。 */
export async function listContributors(deps: GitUseCaseDependencies): Promise<readonly { id: string; displayName: string }[]> {
  const profiles = await deps.contributors.listProfiles();
  return profiles.map((profile) => ({ id: profile.id, displayName: profile.displayName }));
}

/** 创建贡献者档案。 */
export async function addContributor(
  deps: GitUseCaseDependencies,
  profile: { displayName: string; id?: string },
): Promise<{ id: string }> {
  const id = profile.id ?? deps.ids.next();
  await deps.contributors.addProfile({ aliases: [], displayName: profile.displayName, id });
  return { id };
}

/** 分析单个仓库并保存不可变运行结果。 */
export async function analyzeRepository(
  deps: GitUseCaseDependencies,
  config: GitAnalyzeConfig,
  repositoryPath: string,
): Promise<GitAnalysisResult> {
  const profile = await deps.contributors.getProfile(config.contributorProfileId);
  if (profile === null) {
    throw new Error('CONTRIBUTOR_PROFILE_NOT_FOUND');
  }
  const collection = await deps.git.collect(repositoryPath, config.refScope);
  const inRange = collection.commits.filter((commit) =>
    isWithinDateRange(selectCommitDate(commit, config.dateMode), config.dateStart, config.dateEndExclusive),
  );
  const matched = inRange
    .map((commit) => toMatchedCommit(commit, profile))
    .filter((item): item is MatchedCommit => item.profileId !== null);
  const commits = matched.filter((item) => !item.commit.isMerge);
  const stats = computeGitStats(commits.map((item) => item.commit));
  const ancestors = await buildAncestorMap(deps.git, repositoryPath, config.targetRefs);
  const mergeStatuses = resolveAllMergeStatuses(commits, collection, config, ancestors);
  const result: GitAnalysisResult = {
    commits: matched,
    mergeStatuses,
    stats: {
      addedLines: stats.addedLines,
      binaryFiles: stats.binaryFiles,
      changedFiles: stats.changedFiles,
      mergeCommits: stats.mergeCommits,
      originalCommits: stats.originalCommits,
      patchEquivalentGroups: stats.patchEquivalentGroups,
      suspectedDuplicates: stats.suspectedDuplicates,
    },
  };
  await saveRun(deps, config, result, collection);
  return result;
}

/** 单个提交匹配身份。 */
function toMatchedCommit(
  commit: GitCommitRecord,
  profile: { id: string; aliases: readonly import('@tracespec/domain').ContributorAlias[] },
): MatchedCommit {
  const matched = matchIdentity(commit.authorEmail, commit.authorName, [
    { aliases: profile.aliases, id: profile.id },
  ]);
  return { commit, matchRule: matched.rule, profileId: matched.profileId };
}

/** 构造目标引用到祖先集合的映射。 */
async function buildAncestorMap(
  git: GitPort,
  repositoryPath: string,
  targetRefs: readonly string[],
): Promise<Map<string, ReadonlySet<string>>> {
  const map = new Map<string, ReadonlySet<string>>();
  for (const ref of targetRefs) {
    map.set(ref, new Set(await git.listRefAncestors(repositoryPath, ref)));
  }
  return map;
}

/** 为每条提交计算合入状态。 */
function resolveAllMergeStatuses(
  commits: readonly MatchedCommit[],
  collection: GitCollection,
  config: GitAnalyzeConfig,
  ancestors: ReadonlyMap<string, ReadonlySet<string>>,
): Readonly<Record<string, MergeStatus>> {
  const mergeCommits = collection.commits.filter((commit) => commit.isMerge);
  const mergedHashes = new Set(
    mergeCommits
      .filter((merge) => config.targetRefs.some((ref) => ancestors.get(ref)?.has(merge.fullHash) === true))
      .flatMap((merge) => merge.parents),
  );
  const result: Record<string, MergeStatus> = {};
  for (const item of commits) {
    result[item.commit.fullHash] = resolveMergeStatus({
      ancestorsByRef: ancestors,
      commit: item.commit,
      hasMergeEvidence: mergedHashes.has(item.commit.fullHash),
      hasPatchEquivalentOnTarget: false,
      refsStale: config.targetRefs.some((ref) => isRefStale(collection, ref)),
      targetRefs: config.targetRefs,
    });
  }
  return result;
}

/** 远程引用最后 fetch 时间为空视为过期。 */
function isRefStale(collection: GitCollection, refName: string): boolean {
  return collection.refs.some((item) => item.refName === refName && item.lastFetchAt === null);
}

/** 保存不可变分析运行。 */
async function saveRun(
  deps: GitUseCaseDependencies,
  config: GitAnalyzeConfig,
  result: GitAnalysisResult,
  collection: GitCollection,
): Promise<void> {
  const startedAt = deps.clock.now();
  await deps.analysis.saveRun({
    config: JSON.stringify(config),
    finishedAt: startedAt,
    id: deps.ids.next(),
    result: JSON.stringify(result),
    snapshotIds: collection.refs.map((ref) => `${ref.refName}:${ref.targetHash}`),
    startedAt,
  });
}
