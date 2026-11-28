/**
 * 原文行级 Diff 领域算法。
 *
 * 需求：比较任意两份 AGENTS 文件内容，输出可渲染的新增/删除/相等行；
 * 使用 LCS 保证最少变更，且不依赖第三方库或运行环境。
 */

/** 单行差异类型。 */
export type DiffLineKind = 'added' | 'equal' | 'removed';

/** 一行差异结果。 */
export interface DiffLine {
  readonly kind: DiffLineKind;
  readonly leftNumber: number | null;
  readonly rightNumber: number | null;
  readonly text: string;
}

/** 归一化换行后切行，避免 CRLF 与 LF 造成整文件差异。 */
export function splitLines(content: string): readonly string[] {
  return content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
}

/** 构造 LCS 动态规划表，表项为左上角可达的最大公共子序列长度。 */
function buildLcsTable(left: readonly string[], right: readonly string[]): number[][] {
  const table = Array.from({ length: left.length + 1 }, () => new Array<number>(right.length + 1).fill(0));
  for (let indexLeft = 1; indexLeft <= left.length; indexLeft += 1) {
    for (let indexRight = 1; indexRight <= right.length; indexRight += 1) {
      const leftValue = left[indexLeft - 1];
      const rightValue = right[indexRight - 1];
      const isEqual = leftValue === rightValue;
      const previousRow = table[indexLeft - 1] ?? [];
      const currentRow = table[indexLeft] ?? [];
      const diagonal = previousRow[indexRight - 1] ?? 0;
      const above = previousRow[indexRight] ?? 0;
      const before = currentRow[indexRight - 1] ?? 0;
      currentRow[indexRight] = isEqual ? diagonal + 1 : Math.max(above, before);
    }
  }
  return table;
}

/** 按 LCS 表回溯生成差异行。 */
export function diffLines(leftContent: string, rightContent: string): readonly DiffLine[] {
  const left = splitLines(leftContent);
  const right = splitLines(rightContent);
  const table = buildLcsTable(left, right);
  const result: DiffLine[] = [];
  let indexLeft = left.length;
  let indexRight = right.length;
  while (indexLeft > 0 || indexRight > 0) {
    const leftValue = left[indexLeft - 1];
    const rightValue = right[indexRight - 1];
    if (indexLeft > 0 && indexRight > 0 && leftValue === rightValue) {
      result.push({ kind: 'equal', leftNumber: indexLeft, rightNumber: indexRight, text: leftValue ?? '' });
      indexLeft -= 1;
      indexRight -= 1;
      continue;
    }
    const previousRow = table[indexLeft - 1] ?? [];
    const currentRow = table[indexLeft] ?? [];
    const goUp = indexLeft > 0 && (previousRow[indexRight] ?? 0) >= (currentRow[indexRight - 1] ?? 0);
    if (goUp) {
      result.push({ kind: 'removed', leftNumber: indexLeft, rightNumber: null, text: leftValue ?? '' });
      indexLeft -= 1;
      continue;
    }
    result.push({ kind: 'added', leftNumber: null, rightNumber: indexRight, text: rightValue ?? '' });
    indexRight -= 1;
  }
  return result.reverse();
}

/** 统计差异行数，供报告与 UI 展示。 */
export function countDiffLines(lines: readonly DiffLine[]): { added: number; removed: number } {
  return lines.reduce(
    (total, line) => ({
      added: total.added + (line.kind === 'added' ? 1 : 0),
      removed: total.removed + (line.kind === 'removed' ? 1 : 0),
    }),
    { added: 0, removed: 0 },
  );
}
