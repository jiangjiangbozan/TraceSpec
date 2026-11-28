/**
 * 目录扫描排除规则。
 *
 * 需求：默认排除依赖与构建产物，但排除项必须用户可编辑；
 * 不默认排除所有隐藏目录，因为 .github 等可能包含有价值配置。
 */

/** 官网惯例与产品文档约定的默认排除目录。 */
export const DEFAULT_EXCLUDED_DIRECTORIES: readonly string[] = [
  '.angular',
  '.git',
  '.next',
  '.nuxt',
  '.venv',
  '__pycache__',
  'build',
  'coverage',
  'dist',
  'node_modules',
  'target',
  'vendor',
  'venv',
];

/** 结果按 sorted 输出，便于稳定比对。 */
export function resolveExcludedDirectories(custom: readonly string[] | undefined): readonly string[] {
  const source = custom ?? DEFAULT_EXCLUDED_DIRECTORIES;
  return [...new Set(source.map((item) => item.trim().toLowerCase()))].sort();
}

/** 以相对路径判断任一目录段是否命中排除规则。 */
export function isPathExcluded(relPath: string, excluded: readonly string[]): boolean {
  const segments = relPath.split('/').filter((segment) => segment.length > 0);
  return segments.some((segment) => excluded.includes(segment.toLowerCase()));
}
