#!/usr/bin/env node
/**
 * TraceSpec CLI 入口。
 *
 * 需求：所有输出为 JSON；错误写 stderr 并以非零码退出；
 * 进程边界只在此文件出现。
 */

import { parseCommand } from './commands/parse.js';
import { requireDataLocation, runCommand } from './commands/run.js';

/** 程序入口。 */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const parsed = parseCommand(args);
  if (parsed.command.kind === 'help') {
    process.stdout.write(`${HELP_TEXT}\n`);
    return;
  }
  if (parsed.command.kind === 'error') {
    fail(parsed.command.error);
    return;
  }
  const location = requireDataLocation(parsed.dataDir, process.env.TRACESPEC_DATA_DIR);
  const result = await runCommand(parsed.command, location);
  process.stdout.write(`${JSON.stringify(result.payload, null, 2)}\n`);
}

/** 打印错误并设置退出码。 */
function fail(message: string): void {
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
}

/** 帮助文本。 */
const HELP_TEXT = `TraceSpec CLI

用法: tracespec <命令> [选项] --data-dir <目录>

命令:
  data-dir                        打印解析后的数据目录
  contributor add --name <名称>    创建贡献者档案
  analyze --repo <路径> --profile <ID> --start <ISO> --end <ISO> [--target-ref <refs>]
  report list                     列出报告
  report show --id <ID>           查看报告明细
  report generate --run <ID> --title <标题>
  backup --output <文件>          生成一致性备份
  restore --input <文件> [--force] 从备份恢复

全局:
  --data-dir <目录>               显式指定数据目录（也可用 TRACESPEC_DATA_DIR）
`;

void main().catch((error: unknown) => {
  fail(error instanceof Error ? error.message : String(error));
});
