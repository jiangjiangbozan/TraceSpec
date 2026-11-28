/** CLI 命令解析单测。 */
import { describe, expect, it } from 'vitest';
import { parseCommand } from '../src/commands/parse.js';

describe('cli parse', () => {
  it('解析 data-dir 与全局数据目录', () => {
    const parsed = parseCommand(['data-dir', '--data-dir', 'C:/tmp/tracespec']);
    expect(parsed.dataDir).toBe('C:/tmp/tracespec');
    expect(parsed.command.kind).toBe('data-dir');
  });

  it('缺少数据目录参数时返回明确错误', () => {
    const parsed = parseCommand(['data-dir', '--data-dir']);
    expect(parsed.command).toEqual({ error: 'MISSING_VALUE: --data-dir', kind: 'error' });
  });

  it('解析 analyze 必填项', () => {
    const parsed = parseCommand([
      'analyze', '--repo', '/tmp/p', '--profile', 'p1',
      '--start', '2026-11-01T00:00:00+08:00', '--end', '2026-12-01T00:00:00+08:00',
      '--target-ref', 'origin/main, refs/heads/main',
    ]);
    expect(parsed.command.kind).toBe('analyze');
    if (parsed.command.kind === 'analyze') {
      expect(parsed.command.targetRefs).toEqual(['origin/main', 'refs/heads/main']);
    }
  });

  it('analyze 缺必填项时报错', () => {
    expect(parseCommand(['analyze', '--repo', '/tmp/p']).command.kind).toBe('error');
  });

  it('解析 restore --force 标志', () => {
    const parsed = parseCommand(['restore', '--input', 'backup.db', '--force']);
    expect(parsed.command).toEqual({ input: 'backup.db', kind: 'restore', overwrite: true });
  });

  it('未知命令返回明确错误', () => {
    expect(parseCommand(['unknown']).command).toEqual({ error: 'UNKNOWN_COMMAND: unknown', kind: 'error' });
  });
});
