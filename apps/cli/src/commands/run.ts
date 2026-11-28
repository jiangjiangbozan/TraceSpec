/**
 * CLI 命令执行器。
 *
 * 需求：与 GUI 显式共享数据目录；所有输出为 JSON，便于脚本消费；
 * 不静默创建默认数据目录，必须由 --data-dir 或环境变量显式指定。
 */

import {
  backupDatabase,
  createCore,
  resolveDataLocation,
  restoreDatabase,
  SystemClock,
  type DataLocation,
} from '@tracespec/adapters-node';
import type { GitAnalyzeConfigDto } from '@tracespec/contracts';
import type { Command } from './parse.js';

/** 执行结果。 */
export interface CommandResult {
  readonly payload: unknown;
  readonly status: 'ok';
}

/** 执行命令；返回可序列化的结果对象。 */
export async function runCommand(command: Command, location: DataLocation): Promise<CommandResult> {
  if (command.kind === 'data-dir') {
    return { payload: location, status: 'ok' };
  }
  const core = createCore(location, new SystemClock().now());
  try {
    return await dispatch(command, core, location);
  } finally {
    await core.dispose();
  }
}

/** 按命令类型分派。 */
async function dispatch(command: Command, core: ReturnType<typeof createCore>, location: DataLocation): Promise<CommandResult> {
  if (command.kind === 'contributor-add') {
    return { payload: await core.git.addContributor(command.name), status: 'ok' };
  }
  if (command.kind === 'analyze') {
    return { payload: await analyze(core, command), status: 'ok' };
  }
  if (command.kind === 'report-generate') {
    return { payload: await core.reports.generate(command.runId, command.title), status: 'ok' };
  }
  if (command.kind === 'report-list') {
    return { payload: await core.reports.list(), status: 'ok' };
  }
  if (command.kind === 'report-show') {
    return { payload: await core.reports.detail(command.id), status: 'ok' };
  }
  if (command.kind === 'backup') {
    return { payload: backupDatabase(location.database, command.output), status: 'ok' };
  }
  if (command.kind === 'restore') {
    restoreDatabase(command.input, location.database, command.overwrite);
    return { payload: { restored: location.database }, status: 'ok' };
  }
  throw new Error(`UNSUPPORTED_COMMAND: ${command.kind}`);
}

/** 执行 Git 分析。 */
async function analyze(
  core: ReturnType<typeof createCore>,
  command: Extract<Command, { kind: 'analyze' }>,
): Promise<unknown> {
  const config: GitAnalyzeConfigDto = {
    contributorProfileId: command.profileId,
    dateEndExclusive: command.dateEnd,
    dateMode: 'author',
    dateStart: command.dateStart,
    refScope: { includeLocalBranches: true, includeRemoteTracking: true, includeTags: false },
    repositoryId: 'cli',
    repositoryPath: command.repoPath,
    targetRefs: [...command.targetRefs],
    timezone: 'Asia/Shanghai',
  };
  return core.git.analyze(config);
}

/** 解析数据目录；未显式指定时抛错，不回落到用户目录。 */
export function requireDataLocation(explicit: string | null, envDataDir: string | undefined): DataLocation {
  const root = explicit ?? envDataDir;
  if (root === undefined || root === null) {
    throw new Error('DATA_DIR_REQUIRED: use --data-dir or TRACESPEC_DATA_DIR');
  }
  return resolveDataLocation({ cliDataDir: root });
}
