/**
 * 报告生成与人工修订用例。
 *
 * 需求：规则聚类产生主题；每条主题绑定证据；
 * 人工标注与单份报告修订分离保存，不污染源数据。
 */

import {
  clusterByRules,
  countEvidenceByOrigin,
  DEFAULT_THEME_RULES,
  validateEvidenceReferences,
  type CommitAnnotation,
  type EvidenceRecord,
  type ReportOverride,
  type ThemeRecord,
} from '@tracespec/domain';
import type {
  GenerateReportInput,
  ReportDetail,
  ReportRecord,
  ReportUseCaseDependencies,
} from './report-ports.js';

/** 生成报告：聚类主题、建立证据、持久化。 */
export async function generateReport(
  deps: ReportUseCaseDependencies,
  input: GenerateReportInput,
): Promise<ReportRecord> {
  const commits = input.result.commits.filter((item) => item.commit !== undefined);
  const groups = clusterByRules(
    commits.map((item) => ({ id: item.commit.fullHash, message: item.commit.message })),
    DEFAULT_THEME_RULES,
  );
  const evidence = commits.map((item) =>
    toEvidence(deps, input, item.commit.fullHash, item.commit.message, item.commit.repoId),
  );
  const invalid = validateEvidenceReferences(evidence, new Set(commits.map((item) => item.commit.fullHash)));
  if (invalid.length > 0) {
    throw new Error(`EVIDENCE_REFERENCE_INVALID: ${invalid[0]?.evidenceId ?? ''}`);
  }
  const evidenceByHash = new Map(evidence.map((item) => [item.commitHash ?? '', item.id]));
  const themes: ThemeRecord[] = groups.map((group) =>
    toTheme(deps, group, evidenceByHash, input.result.mergeStatuses),
  );
  const now = deps.clock.now();
  const report: ReportRecord = {
    analysisRunId: input.analysisRunId,
    bodyJson: JSON.stringify({ stats: input.result.stats, origins: countEvidenceByOrigin(evidence) }),
    bodyMd: toMarkdown(input, groups, evidence),
    createdAt: now,
    id: deps.ids.next(),
    pathSnapshotsJson: '[]',
    status: 'draft',
    title: input.title,
    updatedAt: now,
  };
  await deps.reports.addReport(report);
  await deps.reports.addEvidence(evidence.map((item) => ({ ...item, reportId: report.id })));
  await deps.reports.addThemes(themes.map((theme) => ({ ...theme, reportId: report.id })));
  return report;
}

/** 单条提交转证据；commitHash 与 sourceId 可点击追溯。 */
function toEvidence(
  deps: ReportUseCaseDependencies,
  input: GenerateReportInput,
  commitHash: string,
  message: string,
  repoId: string,
): EvidenceRecord {
  return {
    claimStatus: 'fact',
    collectedAt: deps.clock.now(),
    commitHash,
    confidence: null,
    filePath: null,
    id: deps.ids.next(),
    kind: 'commit',
    lineEnd: null,
    lineStart: null,
    origin: 'git',
    payload: JSON.stringify({ message }),
    refSnapshotId: null,
    repoId,
    reportId: null,
    sourceId: commitHash,
  };
}

/** 分组转主题记录；合入状态取组内提交的最保守值。 */
function toTheme(
  deps: ReportUseCaseDependencies,
  group: { commitIds: readonly string[]; ruleId: string; summary: string; title: string },
  evidenceByHash: ReadonlyMap<string, string>,
  mergeStatuses: Readonly<Record<string, string>>,
): ThemeRecord {
  const statuses = group.commitIds.map((hash) => mergeStatuses[hash] ?? 'unknown');
  return {
    commitIds: [...group.commitIds],
    evidenceIds: group.commitIds.flatMap((hash) => {
      const id = evidenceByHash.get(hash);
      return id === undefined ? [] : [id];
    }),
    id: deps.ids.next(),
    mergeStatus: statuses.includes('unknown') ? 'unknown' : (statuses[0] ?? 'unknown'),
    reportId: null,
    source: 'rule',
    summary: group.summary,
    title: group.title,
  };
}

/** 生成 Markdown 报告正文。 */
function toMarkdown(
  input: GenerateReportInput,
  groups: readonly { commitIds: readonly string[]; summary: string; title: string }[],
  evidence: readonly EvidenceRecord[],
): string {
  const lines = [
    `# ${input.title}`,
    '',
    `- 原始提交：${input.result.stats.originalCommits}`,
    `- 新增行：${input.result.stats.addedLines}`,
    `- 变更文件：${input.result.stats.changedFiles}`,
    `- 证据数：${evidence.length}`,
    '',
    ...groups.flatMap((group) => [
      `## ${group.title}`,
      '',
      group.summary,
      '',
      ...group.commitIds.map((hash) => `- \`${hash}\` [证据](${hash})`),
      '',
    ]),
  ];
  return lines.join('\n');
}

/** 读取报告明细。 */
export async function getReportDetail(
  deps: ReportUseCaseDependencies,
  id: string,
): Promise<ReportDetail> {
  const report = await deps.reports.getReport(id);
  if (report === null) {
    throw new Error('REPORT_NOT_FOUND');
  }
  const [evidence, themes] = await Promise.all([
    deps.reports.listEvidence(id),
    deps.reports.listThemes(id),
  ]);
  return { evidence, report, themes };
}

/** 列出报告。 */
export async function listReports(deps: ReportUseCaseDependencies): Promise<readonly ReportRecord[]> {
  return deps.reports.listReports();
}

/** 保存长期人工标注。 */
export async function annotateCommit(
  deps: ReportUseCaseDependencies,
  annotation: Omit<CommitAnnotation, 'updatedAt'>,
): Promise<void> {
  await deps.reports.saveAnnotation({ ...annotation, updatedAt: deps.clock.now() });
}

/** 保存单份报告修订。 */
export async function overrideReport(
  deps: ReportUseCaseDependencies,
  override: Omit<ReportOverride, 'id'>,
): Promise<void> {
  await deps.reports.saveOverride({ ...override, id: deps.ids.next() });
}
