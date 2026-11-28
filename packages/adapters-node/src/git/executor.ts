/**
 * Git CLI 执行器。
 *
 * 需求：参数数组、禁用 shell；超时与取消；输出上限；
 * 记录原始命令与 Git 版本，便于报告附录与排错。
 */

import { spawn } from 'node:child_process';
import type { GitEnvironment, GitPort, GitRunResult, RefScope } from './types.js';
import { parseGitLogNumstat, parseRepositoryDetection } from './porcelain.js';

/** 默认超时（毫秒）。 */
const DEFAULT_TIMEOUT_MS = 60_000;

/** 默认输出上限（字节）。 */
const DEFAULT_MAX_OUTPUT = 32 * 1024 * 1024;

/** 基于 spawn 的 Git 执行器。 */
export class SpawnGitPort implements GitPort {
  constructor(private readonly executablePath: string) {}

  async detectEnvironment(): Promise<GitEnvironment> {
    const result = await this.run(['--version'], process.cwd());
    const version = result.stdout.trim().replace(/^git version\s*/, '');
    return { executablePath: this.executablePath, version };
  }

  async detectRepository(workdir: string): Promise<import('./types.js').RepositoryDetection> {
    const result = await this.run(['rev-parse', '--is-inside-work-tree'], workdir);
    return parseRepositoryDetection(result.stdout.trim(), workdir);
  }

  async collect(workdir: string, scope: RefScope): Promise<import('./types.js').GitCollection> {
    const refs = await this.collectRefs(workdir, scope);
    const commits = await this.collectCommits(workdir, refs.map((ref) => ref.refName));
    return { commits, refs };
  }

  async isAncestor(workdir: string, refName: string, commitHash: string): Promise<boolean> {
    const result = await this.run(['merge-base', '--is-ancestor', commitHash, refName], workdir);
    return result.exitCode === 0;
  }

  async listRefAncestors(workdir: string, refName: string): Promise<readonly string[]> {
    const result = await this.run(['rev-list', refName], workdir);
    return result.stdout.split('\n').filter((line) => line.length > 0);
  }

  /** 采集引用快照。 */
  private async collectRefs(workdir: string, scope: RefScope): Promise<readonly import('@tracespec/domain').GitRefSnapshot[]> {
    const patterns: string[] = [];
    if (scope.includeLocalBranches) {
      patterns.push('refs/heads/');
    }
    if (scope.includeRemoteTracking) {
      patterns.push('refs/remotes/');
    }
    if (scope.includeTags) {
      patterns.push('refs/tags/');
    }
    if (patterns.length === 0) {
      return [];
    }
    const result = await this.run(['for-each-ref', '--format=%(refname)%09%(objectname)', ...patterns], workdir);
    return result.stdout
      .split('\n')
      .filter((line) => line.includes('\t'))
      .map((line) => {
        const [refName = '', targetHash = ''] = line.split('\t');
        return {
          lastFetchAt: refName.startsWith('refs/remotes/') ? null : 'n/a',
          refName,
          refType: toRefType(refName),
          targetHash,
        };
      });
  }

  /** 采集提交：使用 NUL 分隔的机器可读格式；refs 必须是完整引用名。 */
  private async collectCommits(workdir: string, refs: readonly string[]): Promise<readonly import('@tracespec/domain').GitCommitRecord[]> {
    if (refs.length === 0) {
      return [];
    }
    const format = ['%H', '%P', '%an', '%ae', '%aI', '%ai', '%cn', '%ce', '%cI', '%ci', '%s'].join('%x00');
    const result = await this.run(['log', `--format=${format}`, '--numstat', ...refs], workdir);
    return parseGitLogNumstat(result.stdout);
  }

  /** 执行一次 Git 命令。 */
  private async run(args: readonly string[], cwd: string): Promise<GitRunResult> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.executablePath, [...args], { cwd, shell: false });
      let stdout = '';
      let stderr = '';
      let settled = false;
      const timer = setTimeout(() => child.kill('SIGKILL'), DEFAULT_TIMEOUT_MS);
      child.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString('utf8');
        if (Buffer.byteLength(stdout) > DEFAULT_MAX_OUTPUT) {
          child.kill('SIGKILL');
        }
      });
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf8');
      });
      child.on('error', (error: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(error);
      });
      child.on('close', (code: number | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ command: ['git', ...args].join(' '), exitCode: code ?? 1, stderr, stdout });
      });
    });
  }
}

/** 引用名转引用类型。 */
function toRefType(refName: string): 'local' | 'remote_tracking' | 'tag' {
  if (refName.startsWith('refs/remotes/')) return 'remote_tracking';
  if (refName.startsWith('refs/tags/')) return 'tag';
  return 'local';
}
