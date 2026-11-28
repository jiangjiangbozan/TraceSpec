/**
 * CLI 命令解析纯函数。
 *
 * 需求：不猜测用户意图；缺少必填参数或未知命令时返回明确错误，
 * 由入口层打印帮助并以非零码退出。
 */

/** 分析命令。 */
export interface AnalyzeCommand {
  readonly dateEnd: string;
  readonly dateStart: string;
  readonly kind: 'analyze';
  readonly profileId: string;
  readonly repoPath: string;
  readonly targetRefs: readonly string[];
}

/** 命令联合类型。字段按字母序排列。 */
export type Command =
  | AnalyzeCommand
  | { readonly input: string; readonly kind: 'restore'; readonly overwrite: boolean }
  | { readonly kind: 'backup'; readonly output: string }
  | { readonly kind: 'contributor-add'; readonly name: string }
  | { readonly kind: 'data-dir' }
  | { readonly kind: 'help' }
  | { readonly id: string; readonly kind: 'report-show' }
  | { readonly kind: 'report-list' }
  | { readonly kind: 'report-generate'; readonly runId: string; readonly title: string }
  | { readonly error: string; readonly kind: 'error' };

/** 解析结果含全局数据目录。 */
export interface ParsedCommand {
  readonly command: Command;
  readonly dataDir: string | null;
}

/** 参数键值对解析结果。 */
interface Options {
  readonly flags: ReadonlySet<string>;
  readonly values: ReadonlyMap<string, string>;
}

/** 解析命令行参数。 */
export function parseCommand(args: readonly string[]): ParsedCommand {
  const extracted = extractDataDir(args);
  if (extracted.error !== null) {
    return { command: { error: extracted.error, kind: 'error' }, dataDir: null };
  }
  const [head = '', ...rest] = extracted.rest;
  const options = parseOptions(rest);
  return {
    command: toCommand(head, options),
    dataDir: extracted.dataDir,
  };
}

/** 数据目录抽取结果。 */
interface DataDirExtraction {
  readonly dataDir: string | null;
  readonly error: string | null;
  readonly rest: readonly string[];
}

/** 从任意位置抽出全局 --data-dir。 */
function extractDataDir(args: readonly string[]): DataDirExtraction {
  const rest: string[] = [];
  let dataDir: string | null = null;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--data-dir') {
      const value = args[index + 1];
      if (value === undefined || value.startsWith('--')) {
        return { dataDir: null, error: 'MISSING_VALUE: --data-dir', rest: [] };
      }
      dataDir = value;
      index += 1;
      continue;
    }
    rest.push(arg ?? '');
  }
  return { dataDir, error: null, rest };
}

/** 解析 --key value 与 --flag。 */
function parseOptions(args: readonly string[]): Options {
  const values = new Map<string, string>();
  const flags = new Set<string>();
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? '';
    if (!arg.startsWith('--')) {
      continue;
    }
    const value = args[index + 1];
    if (value !== undefined && !value.startsWith('--')) {
      values.set(arg.slice(2), value);
      index += 1;
      continue;
    }
    flags.add(arg.slice(2));
  }
  return { flags, values };
}

/** 根据子命令与选项构造命令。 */
function toCommand(head: string, options: Options): Command {
  if (head === '' || head === '--help' || head === 'help') {
    return { kind: 'help' };
  }
  if (head === 'data-dir') {
    return { kind: 'data-dir' };
  }
  if (head === 'analyze') {
    return toAnalyze(options.values);
  }
  if (head === 'backup') {
    return requireValue(options.values, 'output', (output) => ({ kind: 'backup', output }));
  }
  if (head === 'restore') {
    return requireValue(options.values, 'input', (input) => ({
      input,
      kind: 'restore',
      overwrite: options.flags.has('force'),
    }));
  }
  if (head === 'contributor') {
    return requireValue(options.values, 'name', (name) => ({ kind: 'contributor-add', name }));
  }
  if (head === 'report') {
    return toReport(options.values);
  }
  return { error: `UNKNOWN_COMMAND: ${head}`, kind: 'error' };
}

/** 构造 analyze 命令，必填项缺失时报错。 */
function toAnalyze(values: ReadonlyMap<string, string>): Command {
  const repoPath = values.get('repo');
  const profileId = values.get('profile');
  const dateStart = values.get('start');
  const dateEnd = values.get('end');
  if (repoPath === undefined || profileId === undefined || dateStart === undefined || dateEnd === undefined) {
    return { error: 'ANALYZE_REQUIRES_REPO_PROFILE_START_END', kind: 'error' };
  }
  const refs = values.get('target-ref') ?? '';
  return {
    dateEnd,
    dateStart,
    kind: 'analyze',
    profileId,
    repoPath,
    targetRefs: refs.split(',').map((item) => item.trim()).filter((item) => item.length > 0),
  };
}

/** 构造报告子命令。 */
function toReport(values: ReadonlyMap<string, string>): Command {
  const runId = values.get('run');
  const title = values.get('title');
  if (runId !== undefined && title !== undefined) {
    return { kind: 'report-generate', runId, title };
  }
  const id = values.get('id');
  if (id !== undefined) {
    return { id, kind: 'report-show' };
  }
  return { kind: 'report-list' };
}

/** 必填选项缺失时返回明确错误。 */
function requireValue(
  values: ReadonlyMap<string, string>,
  key: string,
  build: (value: string) => Command,
): Command {
  const value = values.get(key);
  return value === undefined ? { error: `MISSING_OPTION: --${key}`, kind: 'error' } : build(value);
}
