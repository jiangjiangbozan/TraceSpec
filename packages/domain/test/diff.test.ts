import { describe, expect, it } from 'vitest';
import { countDiffLines, diffLines, splitLines } from '../src/diff.js';

describe('diffLines', () => {
  it('相同内容只产生相等行', () => {
    const lines = diffLines('a\nb\n', 'a\nb\n');
    expect(lines.every((line) => line.kind === 'equal')).toBe(true);
    expect(lines.length).toBeGreaterThanOrEqual(2);
  });

  it('新增行与删除行成对出现且带正确行号', () => {
    const lines = diffLines('a\nb', 'a\nc');
    const counts = countDiffLines(lines);
    expect(counts.added).toBe(1);
    expect(counts.removed).toBe(1);
    expect(lines.some((line) => line.kind === 'added' && line.rightNumber === 2)).toBe(true);
  });

  it('CRLF 与 LF 视为同一内容', () => {
    expect(splitLines('a\r\nb')).toEqual(splitLines('a\nb'));
    expect(countDiffLines(diffLines('a\r\nb', 'a\nb'))).toEqual({ added: 0, removed: 0 });
  });
});
