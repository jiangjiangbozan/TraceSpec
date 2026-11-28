/** Git porcelain 输出解析纯函数。 */
import type { RepositoryDetection } from '@tracespec/application';
import type { GitCommitRecord } from '@tracespec/domain';

/** 解析 `rev-parse --is-inside-work-tree` 输出。 */
export function parseRepositoryDetection(output: string, workdir: string): RepositoryDetection {
  if (output !== 'true') {
    return {
      canonicalGitDir: '',
      repoType: 'bare',
      supported: false,
      worktreeRoot: '',
    };
  }
  return {
    canonicalGitDir: '.git',
    repoType: 'normal',
    supported: true,
    worktreeRoot: workdir,
  };
}

/** 解析 numstat 行；二进制文件记为 0 行。 */
function parseNumstat(line: string): { added: number; deleted: number; binary: boolean } {
  const parts = line.split('\t');
  const addedValue = parts[0] ?? '0';
  const deletedValue = parts[1] ?? '0';
  const binary = addedValue === '-' || deletedValue === '-';
  return {
    added: binary ? 0 : Number(addedValue),
    deleted: binary ? 0 : Number(deletedValue),
    binary,
  };
}

/**
 * 解析 `git log --format=<NUL分隔字段> --numstat` 输出。
 *
 * 每个提交以 NUL 分隔的 11 个元数据字段开始，随后是若干 numstat 行；
 * 元数据行中用 `\t` 区分 numstat 行，避免依赖 Git 版本特定分隔符。
 */
export function parseGitLogNumstat(stdout: string): readonly GitCommitRecord[] {
  const result: GitCommitRecord[] = [];
  let current: GitCommitRecord | null = null;
  for (const line of stdout.split('\n')) {
    if (line.includes('\0')) {
      const commit = toCommit(line.split('\0'));
      if (commit === null) {
        continue;
      }
      current = commit;
      result.push(commit);
      continue;
    }
    if (current === null || !line.includes('\t')) {
      continue;
    }
    const stat = parseNumstat(line);
    result[result.length - 1] = {
      ...current,
      additions: current.additions + stat.added,
      deletions: current.deletions + stat.deleted,
      binaryFiles: current.binaryFiles + (stat.binary ? 1 : 0),
      fileCount: current.fileCount + 1,
    };
    current = result[result.length - 1] ?? null;
  }
  return result;
}

/** NUL 分隔字段转提交记录；字段不足时返回 null。 */
function toCommit(fields: readonly string[]): GitCommitRecord | null {
  if (fields.length < 11) {
    return null;
  }
  const [fullHash = '', parentsValue = '', authorName = '', authorEmail = '', authorDate = '', authorRaw = '', committerName = '', committerEmail = '', committerDate = '', committerRaw = '', message = ''] = fields;
  const parents = parentsValue === '' ? [] : parentsValue.split(' ');
  return {
    additions: 0,
    authorDate,
    authorEmail,
    authorName,
    authorTz: authorRaw.slice(-5),
    binaryFiles: 0,
    committerDate,
    committerEmail,
    committerName,
    committerTz: committerRaw.slice(-5),
    deletions: 0,
    fileCount: 0,
    fullHash,
    id: fullHash,
    isMerge: parents.length > 1,
    message,
    parents,
    patchId: null,
    repoId: '',
  };
}
