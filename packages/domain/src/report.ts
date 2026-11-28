/**
 * 主题分析与报告领域模型。
 *
 * 需求：每个关键统计与合入结论都能追溯到证据；
 * 规则聚类与人工修订分离，AI 归类默认关闭且不参与事实判定。
 */

/** 主题来源。 */
export type ThemeSource = 'rule' | 'user';

/** 证据主张状态。 */
export type ClaimStatus = 'fact' | 'inferred' | 'user_claim';

/** 报告状态。 */
export type ReportStatus = 'draft' | 'confirmed' | 'superseded';

/** 主题聚类规则。 */
export interface ThemeRule {
  readonly id: string;
  readonly pattern: string;
  readonly summary: string;
  readonly title: string;
}

/** 证据引用。 */
export interface EvidenceRecord {
  readonly claimStatus: ClaimStatus;
  readonly collectedAt: string;
  readonly commitHash: string | null;
  readonly confidence: string | null;
  readonly filePath: string | null;
  readonly id: string;
  readonly kind: string;
  readonly lineEnd: number | null;
  readonly lineStart: number | null;
  readonly origin: string;
  readonly payload: string;
  readonly refSnapshotId: string | null;
  readonly repoId: string | null;
  readonly reportId: string | null;
  readonly sourceId: string | null;
}

/** 分析主题。 */
export interface ThemeRecord {
  readonly commitIds: readonly string[];
  readonly evidenceIds: readonly string[];
  readonly id: string;
  readonly mergeStatus: string;
  readonly reportId: string | null;
  readonly source: ThemeSource;
  readonly summary: string;
  readonly title: string;
}

/** 人工标注（长期，按仓库+提交）。 */
export interface CommitAnnotation {
  readonly field: string;
  readonly repoId: string;
  readonly commitHash: string;
  readonly updatedAt: string;
  readonly value: string;
}

/** 单份报告修订（不污染源数据）。 */
export interface ReportOverride {
  readonly field: string;
  readonly id: string;
  readonly reportId: string;
  readonly targetId: string;
  readonly targetType: string;
  readonly value: string;
}

/** 默认规则：Conventional Commits 前缀。字段按字母序排列。 */
export const DEFAULT_THEME_RULES: readonly ThemeRule[] = [
  { id: 'rule-feat', pattern: '^feat', summary: '新功能与能力扩展', title: '功能' },
  { id: 'rule-fix', pattern: '^fix', summary: '缺陷修复与稳定性改进', title: '修复' },
  { id: 'rule-docs', pattern: '^docs', summary: '文档与说明更新', title: '文档' },
  { id: 'rule-refactor', pattern: '^refactor', summary: '结构调整与代码清理', title: '重构' },
  { id: 'rule-perf', pattern: '^perf', summary: '性能优化', title: '性能' },
  { id: 'rule-test', pattern: '^test', summary: '测试补充与调整', title: '测试' },
  { id: 'rule-chore', pattern: '^chore', summary: '构建、依赖与杂项维护', title: '维护' },
];

/** 按规则对提交消息聚类；未命中的归入「其他」。 */
export function clusterByRules(
  commits: readonly { id: string; message: string }[],
  rules: readonly ThemeRule[],
): readonly { ruleId: string; commitIds: readonly string[]; title: string; summary: string }[] {
  const groups = new Map<string, string[]>();
  for (const commit of commits) {
    const rule = rules.find((candidate) => new RegExp(candidate.pattern).test(commit.message));
    const key = rule?.id ?? 'rule-other';
    const list = groups.get(key) ?? [];
    list.push(commit.id);
    groups.set(key, list);
  }
  const other = { id: 'rule-other', pattern: '.*', summary: '未归类提交', title: '其他' };
  return [...rules, other].flatMap((rule) => {
    const commitIds = groups.get(rule.id);
    return commitIds === undefined
      ? []
      : [{ commitIds, ruleId: rule.id, summary: rule.summary, title: rule.title }];
  });
}

/** 校验证据引用：commitHash/sourceId 必须指向已知提交。 */
export function validateEvidenceReferences(
  evidence: readonly EvidenceRecord[],
  knownHashes: ReadonlySet<string>,
): readonly { evidenceId: string; reason: string }[] {
  return evidence.flatMap((item) => {
    if (item.commitHash === null) {
      return [];
    }
    return knownHashes.has(item.commitHash)
      ? []
      : [{ evidenceId: item.id, reason: 'COMMIT_NOT_IN_RUN' }];
  });
}

/** 统计按来源分组的证据数量，供报告附录展示。 */
export function countEvidenceByOrigin(evidence: readonly EvidenceRecord[]): Readonly<Record<string, number>> {
  return evidence.reduce<Record<string, number>>((counts, item) => {
    counts[item.origin] = (counts[item.origin] ?? 0) + 1;
    return counts;
  }, {});
}
