/**
 * 桌面端与分析层共享的传输契约。
 *
 * 需求：Renderer 与 Main 只传 DTO，不传领域对象；
 * 所有外部输入在边界用 Zod 校验，契约变更集中在本文件。
 */

import { z } from 'zod';

/** 项目登记 DTO。 */
export const ProjectDtoSchema = z.object({
  createdAt: z.string(),
  deletedAt: z.string().nullable(),
  id: z.string(),
  lastScanAt: z.string().nullable(),
  name: z.string(),
  note: z.string(),
  rootPath: z.string(),
  status: z.enum(['active', 'deleted', 'path_missing']),
  tags: z.array(z.string()),
  updatedAt: z.string(),
});
export type ProjectDto = z.infer<typeof ProjectDtoSchema>;

/** 添加项目请求。 */
export const AddProjectRequestSchema = z.object({
  name: z.string().min(1),
  note: z.string(),
  rootPath: z.string().min(1),
  tags: z.array(z.string()),
});
export type AddProjectRequest = z.infer<typeof AddProjectRequestSchema>;

/** 按 ID 查询请求。 */
export const IdRequestSchema = z.object({ id: z.string().min(1) });
export type IdRequest = z.infer<typeof IdRequestSchema>;

/** 重新定位项目请求。 */
export const RelocateProjectRequestSchema = z.object({
  id: z.string().min(1),
  rootPath: z.string().min(1),
});
export type RelocateProjectRequest = z.infer<typeof RelocateProjectRequestSchema>;

/** AGENTS 文件 DTO。 */
export const AgentFileDtoSchema = z.object({
  createdAt: z.string(),
  exists: z.boolean(),
  fileName: z.string(),
  id: z.string(),
  lastScanAt: z.string().nullable(),
  level: z.enum(['nested', 'root']),
  path: z.string(),
  projectId: z.string(),
  relPath: z.string(),
  scopeRoot: z.string(),
  sizeBytes: z.number().int().nonnegative(),
});
export type AgentFileDto = z.infer<typeof AgentFileDtoSchema>;

/** 文件内容 DTO。 */
export const AgentContentDtoSchema = z.object({
  content: z.string(),
  versions: z.array(z.string()),
});
export type AgentContentDto = z.infer<typeof AgentContentDtoSchema>;

/** 文件内容写入请求。 */
export const WriteAgentFileRequestSchema = z.object({
  content: z.string(),
  id: z.string().min(1),
});
export type WriteAgentFileRequest = z.infer<typeof WriteAgentFileRequestSchema>;

/** 两文件比较请求。 */
export const CompareFilesRequestSchema = z.object({
  leftId: z.string().min(1),
  rightId: z.string().min(1),
});
export type CompareFilesRequest = z.infer<typeof CompareFilesRequestSchema>;

/** 差异行 DTO。 */
export const DiffLineDtoSchema = z.object({
  kind: z.enum(['added', 'equal', 'removed']),
  leftNumber: z.number().int().nullable(),
  rightNumber: z.number().int().nullable(),
  text: z.string(),
});
export type DiffLineDto = z.infer<typeof DiffLineDtoSchema>;

/** 文件事件 DTO。 */
export const AgentFileEventDtoSchema = z.object({
  detectedAt: z.string(),
  id: z.string(),
  kind: z.enum(['added', 'deleted', 'modified', 'move_candidate']),
  path: z.string(),
});
export type AgentFileEventDto = z.infer<typeof AgentFileEventDtoSchema>;

/** 扫描结果 DTO。 */
export const ScanResultDtoSchema = z.object({
  errors: z.array(z.string()),
  projectId: z.string(),
  stats: z.object({
    added: z.number().int(),
    deleted: z.number().int(),
    modified: z.number().int(),
    moved: z.number().int(),
    scanned: z.number().int(),
  }),
});
export type ScanResultDto = z.infer<typeof ScanResultDtoSchema>;

/** Git 环境 DTO。 */
export const GitEnvironmentDtoSchema = z.object({
  executablePath: z.string(),
  version: z.string(),
});
export type GitEnvironmentDto = z.infer<typeof GitEnvironmentDtoSchema>;

/** 仓库检测 DTO。 */
export const RepositoryDetectionDtoSchema = z.object({
  canonicalGitDir: z.string(),
  repoType: z.enum(['bare', 'normal', 'submodule', 'worktree']),
  supported: z.boolean(),
  worktreeRoot: z.string(),
});
export type RepositoryDetectionDto = z.infer<typeof RepositoryDetectionDtoSchema>;

/** Git 分析配置 DTO。 */
export const GitAnalyzeConfigSchema = z.object({
  contributorProfileId: z.string().min(1),
  dateEndExclusive: z.string().min(1),
  dateMode: z.enum(['author', 'committer']),
  dateStart: z.string().min(1),
  refScope: z.object({
    includeLocalBranches: z.boolean(),
    includeRemoteTracking: z.boolean(),
    includeTags: z.boolean(),
  }),
  repositoryId: z.string().min(1),
  repositoryPath: z.string().min(1),
  targetRefs: z.array(z.string()),
  timezone: z.string().min(1),
});
export type GitAnalyzeConfigDto = z.infer<typeof GitAnalyzeConfigSchema>;

/** 贡献者 DTO。 */
export const ContributorDtoSchema = z.object({
  displayName: z.string(),
  id: z.string(),
});
export type ContributorDto = z.infer<typeof ContributorDtoSchema>;

/** 分析结果 DTO。 */
export const GitAnalysisResultDtoSchema = z.object({
  commits: z.array(z.object({
    commitHash: z.string(),
    matchRule: z.string(),
    message: z.string(),
  })),
  mergeStatuses: z.record(z.string(), z.string()),
  stats: z.object({
    addedLines: z.number(),
    binaryFiles: z.number(),
    changedFiles: z.number(),
    mergeCommits: z.number(),
    originalCommits: z.number(),
    patchEquivalentGroups: z.number(),
    suspectedDuplicates: z.number(),
  }),
});
export type GitAnalysisResultDto = z.infer<typeof GitAnalysisResultDtoSchema>;

/** 报告 DTO。 */
export const ReportDtoSchema = z.object({
  analysisRunId: z.string(),
  bodyJson: z.string(),
  bodyMd: z.string(),
  createdAt: z.string(),
  id: z.string(),
  status: z.enum(['draft', 'confirmed', 'superseded']),
  title: z.string(),
  updatedAt: z.string(),
});
export type ReportDto = z.infer<typeof ReportDtoSchema>;

/** 证据 DTO。 */
export const EvidenceDtoSchema = z.object({
  claimStatus: z.enum(['fact', 'inferred', 'user_claim']),
  commitHash: z.string().nullable(),
  id: z.string(),
  kind: z.string(),
  origin: z.string(),
  payload: z.string(),
  repoId: z.string().nullable(),
  sourceId: z.string().nullable(),
});
export type EvidenceDto = z.infer<typeof EvidenceDtoSchema>;

/** 主题 DTO。 */
export const ThemeDtoSchema = z.object({
  commitIds: z.array(z.string()),
  evidenceIds: z.array(z.string()),
  id: z.string(),
  mergeStatus: z.string(),
  summary: z.string(),
  title: z.string(),
});
export type ThemeDto = z.infer<typeof ThemeDtoSchema>;

/** 报告明细 DTO。 */
export const ReportDetailDtoSchema = z.object({
  evidence: z.array(EvidenceDtoSchema),
  report: ReportDtoSchema,
  themes: z.array(ThemeDtoSchema),
});
export type ReportDetailDto = z.infer<typeof ReportDetailDtoSchema>;

/** 报告生成请求。 */
export const GenerateReportRequestSchema = z.object({
  analysisRunId: z.string().min(1),
  title: z.string().min(1),
});
export type GenerateReportRequest = z.infer<typeof GenerateReportRequestSchema>;

/** 数据目录 DTO。 */
export const DataLocationDtoSchema = z.object({
  credentials: z.string(),
  database: z.string(),
  mode: z.enum(['cli', 'installed', 'portable']),
  root: z.string(),
});
export type DataLocationDto = z.infer<typeof DataLocationDtoSchema>;
