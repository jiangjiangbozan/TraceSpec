import { describe, expect, it } from 'vitest';
import { directoryOf, findParentScopePaths } from '../src/scope.js';

describe('scope', () => {
  it('目录层级计算正确', () => {
    expect(directoryOf('AGENTS.md')).toBe('');
    expect(directoryOf('src/core/AGENTS.md')).toBe('src/core');
  });

  it('按由近到远返回父级规范', () => {
    const paths = ['AGENTS.md', 'src/AGENTS.md', 'src/core/AGENTS.md', 'test/AGENTS.md'];
    const parents = findParentScopePaths('src/core/deep/AGENTS.md', paths);
    expect(parents).toEqual(['src/core/AGENTS.md', 'src/AGENTS.md', 'AGENTS.md']);
  });

  it('根目录文件没有父级', () => {
    expect(findParentScopePaths('AGENTS.md', ['src/AGENTS.md'])).toEqual([]);
  });
});
