/**
 * AGENTS 文件作用域链。
 *
 * 需求：展示某目录受哪些上级规范约束；只给出"可能的作用范围"，
 * 不绑定任何特定 AI 工具的继承语义。
 */

/**
 * 计算从项目根到目标目录的父级作用域路径。
 *
 * - 输入 relPath 使用项目内相对路径，分隔符统一为 `/`。
 * - 输出按层级由近到远排列，调用方可直接展示为"父级规范"。
 */
export function findParentScopePaths(targetRelPath: string, allRelPaths: readonly string[]): readonly string[] {
  const targetDirectory = directoryOf(targetRelPath);
  if (targetDirectory === '') {
    return [];
  }
  const ancestors = new Set<string>(['']);
  const segments = targetDirectory.split('/').filter((segment) => segment.length > 0);
  for (let depth = 1; depth <= segments.length; depth += 1) {
    ancestors.add(segments.slice(0, depth).join('/'));
  }
  return allRelPaths
    .filter((path) => ancestors.has(directoryOf(path)) || ancestors.has(path.replace(/\/agents\.md$/i, '')))
    .filter((path) => path.toLowerCase() !== targetRelPath.toLowerCase())
    .sort((left, right) => right.length - left.length);
}

/** 取文件所在目录；根目录文件返回空串。 */
export function directoryOf(relPath: string): string {
  const index = relPath.lastIndexOf('/');
  return index === -1 ? '' : relPath.slice(0, index);
}
