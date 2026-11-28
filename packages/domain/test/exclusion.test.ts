import { describe, expect, it } from 'vitest';
import { isPathExcluded, resolveExcludedDirectories } from '../src/exclusion.js';

describe('exclusion', () => {
  it('默认排除 node_modules 与 dist', () => {
    const excluded = resolveExcludedDirectories(undefined);
    expect(isPathExcluded('src/node_modules/pkg/index.js', excluded)).toBe(true);
    expect(isPathExcluded('dist/main.js', excluded)).toBe(true);
  });

  it('不排除 .github', () => {
    const excluded = resolveExcludedDirectories(undefined);
    expect(isPathExcluded('.github/workflows/ci.yml', excluded)).toBe(false);
  });

  it('自定义规则覆盖默认规则且大小写不敏感', () => {
    const excluded = resolveExcludedDirectories(['Generated']);
    expect(excluded).toEqual(['generated']);
    expect(isPathExcluded('src/generated/a.md', excluded)).toBe(true);
    expect(isPathExcluded('src/node_modules/a.md', excluded)).toBe(false);
  });
});
