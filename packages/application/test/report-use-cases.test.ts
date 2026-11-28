/** 报告用例测试：内存仓储，不碰真实状态。 */
import { describe, expect, it } from 'vitest';
import type {
  CommitAnnotation,
  EvidenceRecord,
  GitCommitRecord,
  ReportOverride,
  ThemeRecord,
} from '@tracespec/domain';
import type {
  GitAnalysisResult,
  ReportRecord,
  ReportUseCaseDependencies,
} from '../src/index.js';
import { generateReport, getReportDetail, listReports } from '../src/report-use-cases.js';
import { createMemoryDeps } from './support/memory-deps.js';

class MemoryReports {
  readonly annotations: CommitAnnotation[] = [];
  readonly evidence: EvidenceRecord[] = [];
  readonly overrides: ReportOverride[] = [];
  readonly reports: ReportRecord[] = [];
  readonly themes: ThemeRecord[] = [];

  async addEvidence(items: readonly EvidenceRecord[]): Promise<void> {
    this.evidence.push(...items);
  }

  async addReport(report: ReportRecord): Promise<void> {
    this.reports.push(report);
  }

  async addThemes(items: readonly ThemeRecord[]): Promise<void> {
    this.themes.push(...items);
  }

  async getReport(id: string): Promise<ReportRecord | null> {
    return this.reports.find((item) => item.id === id) ?? null;
  }

  async listAnnotations(): Promise<readonly CommitAnnotation[]> {
    return this.annotations;
  }

  async listEvidence(reportId: string): Promise<readonly EvidenceRecord[]> {
    return this.evidence.filter((item) => item.reportId === reportId);
  }

  async listReports(): Promise<readonly ReportRecord[]> {
    return this.reports;
  }

  async listThemes(reportId: string): Promise<readonly ThemeRecord[]> {
    return this.themes.filter((item) => item.reportId === reportId);
  }

  async saveAnnotation(annotation: CommitAnnotation): Promise<void> {
    this.annotations.push(annotation);
  }

  async saveOverride(override: ReportOverride): Promise<void> {
    this.overrides.push(override);
  }
}

function depsWithReports(): ReportUseCaseDependencies & { reportsStore: MemoryReports } {
  const base = createMemoryDeps();
  const reportsStore = new MemoryReports();
  return { ...base, reports: reportsStore, reportsStore };
}

function result(): GitAnalysisResult {
  const commit: GitCommitRecord = {
    additions: 10,
    authorDate: '2026-11-28T10:00:00+08:00',
    authorEmail: 'user@example.com',
    authorName: 'user',
    authorTz: '+0800',
    binaryFiles: 0,
    committerDate: '2026-11-28T10:00:00+08:00',
    committerEmail: 'user@example.com',
    committerName: 'user',
    committerTz: '+0800',
    deletions: 0,
    fileCount: 1,
    fullHash: 'aaa',
    id: 'r1:aaa',
    isMerge: false,
    message: 'feat: add',
    parents: [],
    patchId: null,
    repoId: 'r1',
  };
  return {
    commits: [{ commit, matchRule: 'email', profileId: 'p1' }],
    mergeStatuses: { aaa: 'directly_reachable' },
    stats: {
      addedLines: 10,
      binaryFiles: 0,
      changedFiles: 1,
      mergeCommits: 0,
      originalCommits: 1,
      patchEquivalentGroups: 0,
      suspectedDuplicates: 0,
    },
  };
}

describe('report use cases', () => {
  it('生成报告并绑定证据与主题', async () => {
    const deps = depsWithReports();
    const report = await generateReport(deps, { analysisRunId: 'run-1', result: result(), title: '周报' });
    expect(report.status).toBe('draft');
    expect(deps.reportsStore.evidence).toHaveLength(1);
    expect(deps.reportsStore.themes).toHaveLength(1);
    expect(deps.reportsStore.evidence[0]?.commitHash).toBe('aaa');
  });

  it('主题合入状态来自分析结果而非硬编码', async () => {
    const deps = depsWithReports();
    await generateReport(deps, { analysisRunId: 'run-1', result: result(), title: '周报' });
    expect(deps.reportsStore.themes[0]?.mergeStatus).toBe('directly_reachable');
  });

  it('明细返回证据与主题', async () => {
    const deps = depsWithReports();
    const report = await generateReport(deps, { analysisRunId: 'run-1', result: result(), title: '周报' });
    const detail = await getReportDetail(deps, report.id);
    expect(detail.evidence).toHaveLength(1);
    expect(detail.themes).toHaveLength(1);
    expect((await listReports(deps)).length).toBe(1);
  });
});
