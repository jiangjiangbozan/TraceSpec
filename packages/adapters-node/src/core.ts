/**
 * Core 组合根。
 *
 * 需求：Electron Main 与 CLI 都只装配本函数返回的用例集合，
 * 不直接 new Database、不直接 spawn Git、不直接读文件。
 */

import type Database from 'better-sqlite3';
import {
  addContributor,
  addProject,
  analyzeRepository,
  generateReport,
  compareAgentFiles,
  listAgentFiles,
  listFileEvents,
  inspectGitEnvironment,
  inspectRepository,
  listContributors,
  listReports,
  listProjects,
  listScopeChain,
  getReportDetail,
  readAgentFile,
  reconcileProjectPaths,
  relocateProject,
  scanProject,
  softDeleteProject,
  type AgentUseCaseDependencies,
  type GitAnalyzeConfig,
  type GitUseCaseDependencies,
  type ProjectUseCaseDependencies,
  type ReportRecord,
  type ReportThemeView,
  type ReportUseCaseDependencies,
  updateAgentFile,
} from '@tracespec/application';
import { resolveExcludedDirectories, type EvidenceRecord, type ProjectRecord } from '@tracespec/domain';
import type {
  AddProjectRequest,
  AgentContentDto,
  AgentFileDto,
  AgentFileEventDto,
  ContributorDto,
  DiffLineDto,
  GitAnalyzeConfigDto,
  GitAnalysisResultDto,
  GitEnvironmentDto,
  ProjectDto,
  ReportDetailDto,
  ReportDto,
  RepositoryDetectionDto,
  ScanResultDto,
} from '@tracespec/contracts';
import { NodeFileSystem } from './filesystem.js';
import { SpawnGitPort } from './git/executor.js';
import { SqliteAnalysisRepository, SqliteContributorRepository } from './sqlite/git-repository.js';
import { openDatabase } from './sqlite/database.js';
import { SqliteAgentRepository } from './sqlite/agent-repository.js';
import { SqliteProjectRepository } from './sqlite/project-repository.js';
import { SqliteReportRepository } from './sqlite/report-repository.js';
import { SystemClock, UuidGenerator } from './system.js';
import { ChokidarWatchPort } from './watcher.js';
import type { DataLocation } from './location.js';

/** 桌面应用暴露给宿主的用例集合。 */
export interface Core {
  readonly agents: {
    compare(leftId: string, rightId: string): Promise<readonly DiffLineDto[]>;
    list(projectId: string): Promise<readonly AgentFileDto[]>;
    read(fileId: string): Promise<AgentContentDto>;
    scope(fileId: string): Promise<readonly AgentFileDto[]>;
    write(fileId: string, content: string): Promise<string>;
    events(projectId: string): Promise<readonly AgentFileEventDto[]>;
    scan(projectId: string): Promise<ScanResultDto>;
  };
  readonly projects: {
    add(input: AddProjectRequest): Promise<ProjectDto>;
    list(): Promise<readonly ProjectDto[]>;
    relocate(id: string, rootPath: string): Promise<ProjectDto>;
    remove(id: string): Promise<void>;
    reconcile(): Promise<readonly ProjectDto[]>;
  };
  readonly git: {
    inspect(): Promise<GitEnvironmentDto>;
    detectRepository(path: string): Promise<RepositoryDetectionDto>;
    listContributors(): Promise<readonly ContributorDto[]>;
    addContributor(displayName: string): Promise<ContributorDto>;
    analyze(config: GitAnalyzeConfigDto): Promise<GitAnalysisResultDto>;
  };
  readonly reports: {
    generate(analysisRunId: string, title: string): Promise<ReportDto>;
    detail(id: string): Promise<ReportDetailDto>;
    list(): Promise<readonly ReportDto[]>;
  };
  readonly location: DataLocation;
  /** 启动文件监听；事件只触发项目复核扫描。 */
  startWatching(): Promise<void>;
  dispose(): Promise<void>;
}

/** 创建 Core 实例。 */
export function createCore(location: DataLocation, appliedAt: string): Core {
  const db = openDatabase(location.database, appliedAt);
  const clock = new SystemClock();
  const ids = new UuidGenerator();
  const fileSystem = new NodeFileSystem();
  const projects = new SqliteProjectRepository(db);
  const agents = new SqliteAgentRepository(db);
  const analysis = new SqliteAnalysisRepository(db);
  const contributors = new SqliteContributorRepository(db, clock);
  const reports = new SqliteReportRepository(db, ids);
  const git = new SpawnGitPort('git');
  const watcher = new ChokidarWatchPort();
  const deps: AgentUseCaseDependencies & ProjectUseCaseDependencies = {
    agents,
    clock,
    excludedDirectories: resolveExcludedDirectories(undefined),
    fileSystem,
    ids,
    projects,
  };
  return {
    location,
    agents: createAgentApi(deps),
    projects: createProjectApi(deps),
    git: createGitApi({ analysis, clock, contributors, git, ids }),
    reports: createReportApi({ analysis, clock, ids, reports }),
    startWatching: () => startWatching(deps, projects, watcher),
    dispose: () => disposeCore(db, watcher),
  };
}

/** 构造 Git 用例接口。 */
function createGitApi(deps: GitUseCaseDependencies): Core['git'] {
  return {
    addContributor: async (displayName) => {
      const created = await addContributor(deps, { displayName });
      return { displayName, id: created.id };
    },
    analyze: async (config) => toAnalysisDto(
      await analyzeRepository(deps, toGitAnalyzeConfig(config), config.repositoryPath),
    ),
    detectRepository: (repoPath) => inspectRepository(deps, repoPath),
    inspect: () => inspectGitEnvironment(deps),
    listContributors: () => listContributors(deps),
  };
}

/** 构造报告用例接口。 */
function createReportApi(deps: ReportUseCaseDependencies & { analysis: SqliteAnalysisRepository }): Core['reports'] {
  return {
    detail: async (id) => {
      const detail = await getReportDetail(deps, id);
      return {
        evidence: detail.evidence.map(toEvidenceDto),
        report: toReportDto(detail.report),
        themes: detail.themes.map(toThemeDto),
      };
    },
    generate: async (analysisRunId, title) => {
      const run = await deps.analysis.getRun(analysisRunId);
      if (run === null) {
        throw new Error('ANALYSIS_RUN_NOT_FOUND');
      }
      const stored: unknown = JSON.parse(run.result);
      if (!isAnalysisResult(stored)) {
        throw new Error('ANALYSIS_RUN_RESULT_INVALID');
      }
      const report = await generateReport(deps, {
        analysisRunId,
        result: stored,
        title,
      });
      return toReportDto(report);
    },
    list: async () => (await listReports(deps)).map(toReportDto),
  };
}

/** 校验存储的分析结果结构，避免把任意 JSON 当作领域对象。 */
function isAnalysisResult(value: unknown): value is import('@tracespec/application').GitAnalysisResult {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as { commits?: unknown; mergeStatuses?: unknown; stats?: unknown };
  return Array.isArray(candidate.commits) && typeof candidate.mergeStatuses === 'object' && typeof candidate.stats === 'object';
}

/** 报告记录转 DTO。 */
function toReportDto(report: ReportRecord): ReportDto {
  return {
    analysisRunId: report.analysisRunId,
    bodyJson: report.bodyJson,
    bodyMd: report.bodyMd,
    createdAt: report.createdAt,
    id: report.id,
    status: report.status,
    title: report.title,
    updatedAt: report.updatedAt,
  };
}

/** 证据转 DTO。 */
function toEvidenceDto(item: EvidenceRecord): import('@tracespec/contracts').EvidenceDto {
  return {
    claimStatus: item.claimStatus,
    commitHash: item.commitHash,
    id: item.id,
    kind: item.kind,
    origin: item.origin,
    payload: item.payload,
    repoId: item.repoId,
    sourceId: item.sourceId,
  };
}

/** 主题转 DTO。 */
function toThemeDto(item: ReportThemeView): import('@tracespec/contracts').ThemeDto {
  return {
    commitIds: [...item.commitIds],
    evidenceIds: [...item.evidenceIds],
    id: item.id,
    mergeStatus: item.mergeStatus,
    summary: item.summary,
    title: item.title,
  };
}

/** DTO 转领域分析配置。 */
function toGitAnalyzeConfig(config: GitAnalyzeConfigDto): GitAnalyzeConfig {
  return {
    contributorProfileId: config.contributorProfileId,
    dateEndExclusive: config.dateEndExclusive,
    dateMode: config.dateMode,
    dateStart: config.dateStart,
    refScope: config.refScope,
    repositoryId: config.repositoryId,
    targetRefs: config.targetRefs,
    timezone: config.timezone,
  };
}

/** 分析结果转 DTO。 */
function toAnalysisDto(result: import('@tracespec/application').GitAnalysisResult): GitAnalysisResultDto {
  return {
    commits: result.commits.map((item) => ({
      commitHash: item.commit.fullHash,
      matchRule: item.matchRule,
      message: item.commit.message,
    })),
    mergeStatuses: { ...result.mergeStatuses },
    stats: { ...result.stats },
  };
}

/** 启动监听，事件到达时按项目根匹配并触发复核。 */
async function startWatching(
  deps: AgentUseCaseDependencies,
  projectRepository: SqliteProjectRepository,
  watcher: ChokidarWatchPort,
): Promise<void> {
  const records = await projectRepository.list();
  const roots = records
    .filter((record) => record.status === 'active')
    .map((record) => record.rootPath);
  const projectByRoot = new Map(records.map((record) => [record.rootPath, record.id]));
  await watcher.watch(roots, (changedPath) => {
    const root = [...projectByRoot.keys()].find((candidate) => changedPath.startsWith(candidate));
    const projectId = root === undefined ? undefined : projectByRoot.get(root);
    if (projectId !== undefined) {
      scanProject(deps, projectId).catch((error: unknown) => {
        console.error('[TraceSpec] watch-triggered scan failed', projectId, error);
      });
    }
  });
}

/** 领域项目记录转 DTO。 */
function toProjectDto(record: ProjectRecord): ProjectDto {
  return { ...record, tags: [...record.tags] };
}

/** 构造项目用例接口。 */
function createProjectApi(deps: ProjectUseCaseDependencies): Core['projects'] {
  return {
    add: async (input) => toProjectDto(await addProject(deps, input)),
    list: async () => (await listProjects(deps)).map(toProjectDto),
    reconcile: async () => (await reconcileProjectPaths(deps)).map(toProjectDto),
    relocate: async (id, rootPath) => toProjectDto(await relocateProject(deps, id, rootPath)),
    remove: (id) => softDeleteProject(deps, id),
  };
}

/** 构造 AGENTS 用例接口。 */
function createAgentApi(deps: AgentUseCaseDependencies): Core['agents'] {
  return {
    compare: (leftId, rightId) => compareAgentFiles(deps, leftId, rightId),
    events: (projectId) => listFileEvents(deps, projectId),
    list: (projectId) => listAgentFiles(deps, projectId),
    read: async (fileId) => {
      const result = await readAgentFile(deps, fileId);
      return { content: result.content, versions: result.versions.map((version) => version.id) };
    },
    scan: async (projectId) => {
      const result = await scanProject(deps, projectId);
      return { ...result, errors: [...result.errors] };
    },
    scope: (fileId) => listScopeChain(deps, fileId),
    write: (fileId, content) => updateAgentFile(deps, fileId, content),
  };
}

/** 释放数据库与监听。 */
async function disposeCore(db: Database.Database, watcher: ChokidarWatchPort): Promise<void> {
  watcher.dispose();
  db.close();
}
