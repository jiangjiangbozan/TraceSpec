/** Git 适配器内部类型重导出，避免层层 import。 */
export type {
  ContributorAlias,
  GitCommitRecord,
  GitRefSnapshot,
  MergeStatus,
} from '@tracespec/domain';
export type {
  GitCollection,
  GitEnvironment,
  GitPort,
  RefScope,
  RepositoryDetection,
} from '@tracespec/application';

/** Git 命令执行结果。 */
export interface GitRunResult {
  readonly command: string;
  readonly exitCode: number;
  readonly stderr: string;
  readonly stdout: string;
}
