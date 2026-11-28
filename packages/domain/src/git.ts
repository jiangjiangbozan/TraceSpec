/**
 * Git 分析领域模型与纯函数。
 *
 * 需求：事实（提交、增删行、可达性）由确定性算法计算；
 * 推断（补丁等价、合入状态）必须带证据与不确定状态。
 */

/** 时间口径。 */
export type DateMode = 'author' | 'committer';

/** 身份匹配规则优先级。 */
export type IdentityMatchRule = 'email' | 'email_alias' | 'confirmed_name' | 'unmatched';

/** 合入状态六级。 */
export type MergeStatus =
  | 'directly_reachable'
  | 'merge_commit_evidence'
  | 'patch_equivalent_candidate'
  | 'squash_combined_candidate'
  | 'not_found_in_snapshot'
  | 'unknown';

/** 引用类型。 */
export type RefType = 'local' | 'remote_tracking' | 'tag';

/** 提交记录。 */
export interface GitCommitRecord {
  readonly additions: number;
  readonly authorDate: string;
  readonly authorEmail: string;
  readonly authorName: string;
  readonly authorTz: string;
  readonly binaryFiles: number;
  readonly committerDate: string;
  readonly committerEmail: string;
  readonly committerName: string;
  readonly committerTz: string;
  readonly deletions: number;
  readonly fileCount: number;
  readonly fullHash: string;
  readonly id: string;
  readonly isMerge: boolean;
  readonly message: string;
  readonly parents: readonly string[];
  readonly patchId: string | null;
  readonly repoId: string;
}

/** 引用快照。 */
export interface GitRefSnapshot {
  readonly lastFetchAt: string | null;
  readonly refName: string;
  readonly refType: RefType;
  readonly targetHash: string;
}

/** 身份别名。 */
export interface ContributorAlias {
  readonly confirmed: boolean;
  readonly kind: 'email' | 'email_alias' | 'author_name';
  readonly value: string;
}

/** 身份匹配结果。 */
export interface IdentityMatch {
  readonly profileId: string | null;
  readonly rule: IdentityMatchRule;
}

/** 统计结果。 */
export interface GitStats {
  readonly addedLines: number;
  readonly binaryFiles: number;
  readonly changedFiles: number;
  readonly mergeCommits: number;
  readonly originalCommits: number;
  readonly patchEquivalentGroups: number;
  readonly suspectedDuplicates: number;
}

/**
 * 身份匹配按优先级：邮箱精确 > 邮箱别名 > 已确认作者名 > 未匹配。
 *
 * - 作者名未确认时不参与正式统计，避免同名误判。
 * - 多个档案命中同一邮箱时由调用方传入有序档案列表，取第一个。
 */
export function matchIdentity(
  authorEmail: string,
  authorName: string,
  profiles: readonly { id: string; aliases: readonly ContributorAlias[] }[],
): IdentityMatch {
  const rules: readonly { kind: ContributorAlias['kind']; rule: IdentityMatchRule; value: string; confirmedOnly: boolean }[] = [
    { kind: 'email', rule: 'email', value: authorEmail, confirmedOnly: false },
    { kind: 'email_alias', rule: 'email_alias', value: authorEmail, confirmedOnly: false },
    { kind: 'author_name', rule: 'confirmed_name', value: authorName, confirmedOnly: true },
  ];
  for (const rule of rules) {
    const hit = profiles.find((profile) =>
      profile.aliases.some((alias) =>
        alias.kind === rule.kind &&
        alias.value.toLowerCase() === rule.value.toLowerCase() &&
        (!rule.confirmedOnly || alias.confirmed),
      ),
    );
    if (hit !== undefined) {
      return { profileId: hit.id, rule: rule.rule };
    }
  }
  return { profileId: null, rule: 'unmatched' };
}

/** 按业务时区自然日计算半开区间 [start, end)。 */
export function isWithinDateRange(commitDate: string, start: string, endExclusive: string): boolean {
  return commitDate >= start && commitDate < endExclusive;
}

/**  committer date 与 author date 切换。 */
export function selectCommitDate(commit: GitCommitRecord, mode: DateMode): string {
  return mode === 'author' ? commit.authorDate : commit.committerDate;
}

/** 统计原始提交与补丁等价组，不把 patch-id 当作业务工作量。 */
export function computeGitStats(commits: readonly GitCommitRecord[]): GitStats {
  const contributions = commits.filter((commit) => !commit.isMerge);
  const patchIds = new Set(contributions.map((commit) => commit.patchId).filter((value): value is string => value !== null));
  const duplicateCount = contributions.filter((commit) => commit.patchId !== null).length - patchIds.size;
  return {
    addedLines: contributions.reduce((sum, commit) => sum + commit.additions, 0),
    binaryFiles: contributions.reduce((sum, commit) => sum + commit.binaryFiles, 0),
    changedFiles: contributions.reduce((sum, commit) => sum + commit.fileCount, 0),
    mergeCommits: commits.length - contributions.length,
    originalCommits: contributions.length,
    patchEquivalentGroups: patchIds.size,
    suspectedDuplicates: Math.max(0, duplicateCount),
  };
}

/** 判断提交在当前引用快照中是否直接可达。 */
export function isDirectlyReachable(
  commitHash: string,
  ancestorsByRef: ReadonlyMap<string, ReadonlySet<string>>,
  targetRefs: readonly string[],
): boolean {
  return targetRefs.some((ref) => ancestorsByRef.get(ref)?.has(commitHash) === true);
}

/**
 * 合入状态分级：直接可达 > merge 证据 > 补丁等价候选 > 不确定/未找到。
 *
 * - 过期引用不得降级为「未合入」。
 * - squash/rebase 等无法一一映射的情况标为 unknown。
 */
export function resolveMergeStatus(input: {
  readonly ancestorsByRef: ReadonlyMap<string, ReadonlySet<string>>;
  readonly commit: GitCommitRecord;
  readonly hasMergeEvidence: boolean;
  readonly hasPatchEquivalentOnTarget: boolean;
  readonly refsStale: boolean;
  readonly targetRefs: readonly string[];
}): MergeStatus {
  if (input.refsStale) {
    return 'unknown';
  }
  if (isDirectlyReachable(input.commit.fullHash, input.ancestorsByRef, input.targetRefs)) {
    return 'directly_reachable';
  }
  if (input.hasMergeEvidence) {
    return 'merge_commit_evidence';
  }
  if (input.hasPatchEquivalentOnTarget) {
    return 'patch_equivalent_candidate';
  }
  return 'not_found_in_snapshot';
}
