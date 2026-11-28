/** 报告相关端口。 */
import type {
  CommitAnnotation,
  EvidenceRecord,
  ReportOverride,
  ReportStatus,
  ThemeRecord,
} from '@tracespec/domain';
import type { GitAnalysisResult, IdGeneratorPort, ClockPort } from './git-ports.js';

/** 报告记录。 */
export interface ReportRecord {
  readonly analysisRunId: string;
  readonly bodyJson: string;
  readonly bodyMd: string;
  readonly createdAt: string;
  readonly id: string;
  readonly pathSnapshotsJson: string;
  readonly status: ReportStatus;
  readonly title: string;
  readonly updatedAt: string;
}

/** 报告仓储端口。 */
export interface ReportRepositoryPort {
  addEvidence(evidence: readonly EvidenceRecord[]): Promise<void>;
  addReport(report: ReportRecord): Promise<void>;
  addThemes(themes: readonly ThemeRecord[]): Promise<void>;
  getReport(id: string): Promise<ReportRecord | null>;
  listEvidence(reportId: string): Promise<readonly EvidenceRecord[]>;
  listReports(): Promise<readonly ReportRecord[]>;
  listThemes(reportId: string): Promise<readonly ThemeRecord[]>;
  saveAnnotation(annotation: CommitAnnotation): Promise<void>;
  saveOverride(override: ReportOverride): Promise<void>;
  listAnnotations(): Promise<readonly CommitAnnotation[]>;
}

/** 报告生成依赖。 */
export interface ReportUseCaseDependencies {
  readonly clock: ClockPort;
  readonly ids: IdGeneratorPort;
  readonly reports: ReportRepositoryPort;
}

/** 报告生成输入。 */
export interface GenerateReportInput {
  readonly analysisRunId: string;
  readonly title: string;
  readonly result: GitAnalysisResult;
}

/** 报告主题视图。 */
export interface ReportThemeView {
  readonly commitIds: readonly string[];
  readonly id: string;
  readonly evidenceIds: readonly string[];
  readonly mergeStatus: string;
  readonly summary: string;
  readonly title: string;
}

/** 报告明细视图。 */
export interface ReportDetail {
  readonly evidence: readonly EvidenceRecord[];
  readonly report: ReportRecord;
  readonly themes: readonly ReportThemeView[];
}
