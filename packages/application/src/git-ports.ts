/**
 * Git 分析相关端口。
 *
 * 需求：用例不直接调用 Git CLI 或 SQLite；
 * 采集结果、引用祖先、仓储访问均通过端口注入。
 */

import type {
  ContributorAlias,
  GitCommitRecord,
  GitRefSnapshot,
  MergeStatus,
} from '@tracespec/domain';
export type { ClockPort, IdGeneratorPort } from './ports.js';

/** Git 环境信息。 */
export interface GitEnvironment {
  readonly executablePath: string;
  readonly version: string;
}

/** 仓库检测结果。 */
export interface RepositoryDetection {
  readonly canonicalGitDir: string;
  readonly repoType: 'bare' | 'normal' | 'submodule' | 'worktree';
  readonly supported: boolean;
  readonly worktreeRoot: string;
}

/** 采集范围。 */
export interface RefScope {
  readonly includeLocalBranches: boolean;
  readonly includeRemoteTracking: boolean;
  readonly includeTags: boolean;
}

/** 一次采集的原始结果。 */
export interface GitCollection {
  readonly commits: readonly GitCommitRecord[];
  readonly refs: readonly GitRefSnapshot[];
}

/** Git CLI 能力端口。 */
export interface GitPort {
  detectEnvironment(): Promise<GitEnvironment>;
  detectRepository(workdir: string): Promise<RepositoryDetection>;
  collect(workdir: string, scope: RefScope): Promise<GitCollection>;
  /** 目标提交是否为指定 ref 的祖先。 */
  isAncestor(workdir: string, refName: string, commitHash: string): Promise<boolean>;
  /** 目标提交是否在指定 ref 上可达（含祖先集合），用于 pick-id 等价检测。 */
  listRefAncestors(workdir: string, refName: string): Promise<readonly string[]>;
}

/** 贡献者档案。 */
export interface ContributorProfile {
  readonly aliases: readonly ContributorAlias[];
  readonly displayName: string;
  readonly id: string;
}

/** 分析配置。 */
export interface GitAnalyzeConfig {
  readonly contributorProfileId: string;
  readonly dateEndExclusive: string;
  readonly dateMode: 'author' | 'committer';
  readonly dateStart: string;
  readonly refScope: RefScope;
  readonly repositoryId: string;
  readonly targetRefs: readonly string[];
  readonly timezone: string;
}

/** 提交与匹配结果。 */
export interface MatchedCommit {
  readonly commit: GitCommitRecord;
  readonly matchRule: string;
  readonly profileId: string | null;
}

/** 分析结果。 */
export interface GitAnalysisResult {
  readonly commits: readonly MatchedCommit[];
  readonly mergeStatuses: Readonly<Record<string, MergeStatus>>;
  readonly stats: {
    addedLines: number;
    binaryFiles: number;
    changedFiles: number;
    mergeCommits: number;
    originalCommits: number;
    patchEquivalentGroups: number;
    suspectedDuplicates: number;
  };
}

/** 分析运行仓储端口（不可变快照）。 */
export interface AnalysisRepositoryPort {
  saveRun(record: {
    readonly config: string;
    readonly id: string;
    readonly result: string;
    readonly snapshotIds: readonly string[];
    readonly startedAt: string;
    readonly finishedAt: string;
  }): Promise<void>;
  getRun(id: string): Promise<{ config: string; id: string; result: string } | null>;
  listRuns(): Promise<readonly { id: string; config: string; result: string; finishedAt: string }[]>;
}

/** 贡献者仓储端口。 */
export interface ContributorRepositoryPort {
  getProfile(id: string): Promise<ContributorProfile | null>;
  listProfiles(): Promise<readonly ContributorProfile[]>;
  addProfile(profile: ContributorProfile): Promise<void>;
}
