import { describe, expect, it } from 'vitest';
import {
  clusterByRules,
  countEvidenceByOrigin,
  DEFAULT_THEME_RULES,
  validateEvidenceReferences,
  type EvidenceRecord,
} from '../src/report.js';

function evidence(overrides: Partial<EvidenceRecord> = {}): EvidenceRecord {
  return {
    claimStatus: 'fact',
    collectedAt: '2026-11-28T10:00:00+08:00',
    commitHash: 'aaa',
    confidence: null,
    filePath: null,
    id: 'e1',
    kind: 'commit',
    lineEnd: null,
    lineStart: null,
    origin: 'git',
    payload: '{}',
    refSnapshotId: null,
    repoId: 'r1',
    reportId: null,
    sourceId: 's1',
    ...overrides,
  };
}

describe('report domain', () => {
  it('按规则聚类并归入其他', () => {
    const groups = clusterByRules(
      [
        { id: '1', message: 'feat: add' },
        { id: '2', message: 'fix: bug' },
        { id: '3', message: 'random change' },
      ],
      DEFAULT_THEME_RULES,
    );
    expect(groups.find((group) => group.ruleId === 'rule-feat')?.commitIds).toEqual(['1']);
    expect(groups.find((group) => group.ruleId === 'rule-other')?.commitIds).toEqual(['3']);
  });

  it('校验证据引用只报告未知提交', () => {
    const invalid = validateEvidenceReferences(
      [evidence(), evidence({ commitHash: 'unknown', id: 'e2' }), evidence({ commitHash: null, id: 'e3' })],
      new Set(['aaa']),
    );
    expect(invalid).toEqual([{ evidenceId: 'e2', reason: 'COMMIT_NOT_IN_RUN' }]);
  });

  it('按来源统计证据', () => {
    expect(countEvidenceByOrigin([evidence(), evidence({ id: 'e2' }), evidence({ id: 'e3', origin: 'user' })])).toEqual({
      git: 2,
      user: 1,
    });
  });
});
