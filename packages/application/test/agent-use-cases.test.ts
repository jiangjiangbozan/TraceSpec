import { describe, expect, it } from 'vitest';
import type { ScannedFile } from '../src/index.js';
import { compareAgentFiles, listAgentFiles, readAgentFile, scanProject, updateAgentFile } from '../src/agent-use-cases.js';
import { addProject } from '../src/project-use-cases.js';
import { createMemoryDeps } from './support/memory-deps.js';

/**
 * 构造虚拟扫描文件。
 *
 * 需求：测试不得读取真实磁盘，也不得联网。
 */
function scannedFile(path: string, content: string): ScannedFile {
  return {
    absolutePath: path,
    fileName: 'AGENTS.md',
    fingerprint: {
      bom: false,
      encoding: 'utf-8',
      modifiedAt: '2026-11-27T12:00:00+08:00',
      newlineStyle: 'lf',
      normalizedSha256: `normalized-${content}`,
      rawSha256: `raw-${content}`,
      sizeBytes: content.length,
    },
    relPath: path.replace('/tmp/p/', ''),
  };
}

describe('agent use cases', () => {
  it('扫描发现文件后写索引与快照', async () => {
    const deps = createMemoryDeps();
    const project = await addProject(deps, { name: 'P', note: '', rootPath: '/tmp/p', tags: [] });
    deps.fileSystem.discover = async () => [scannedFile('/tmp/p/AGENTS.md', 'A')];
    deps.fileSystem.readText = async () => 'A';
    const result = await scanProject(deps, project.id);
    expect(result.stats.added).toBe(1);
    expect((await listAgentFiles(deps, project.id))[0]?.exists).toBe(true);
  });

  it('内容修改追加版本且不覆盖历史', async () => {
    const deps = createMemoryDeps();
    const project = await addProject(deps, { name: 'P', note: '', rootPath: '/tmp/p', tags: [] });
    deps.fileSystem.discover = async () => [scannedFile('/tmp/p/AGENTS.md', 'A')];
    deps.fileSystem.readText = async () => 'A';
    await scanProject(deps, project.id);
    deps.fileSystem.discover = async () => [scannedFile('/tmp/p/AGENTS.md', 'B')];
    deps.fileSystem.readText = async () => 'B';
    const result = await scanProject(deps, project.id);
    expect(result.stats.modified).toBe(1);
    expect(deps.agents.snapshots).toHaveLength(2);
  });

  it('文件消失时标记删除但保留索引', async () => {
    const deps = createMemoryDeps();
    const project = await addProject(deps, { name: 'P', note: '', rootPath: '/tmp/p', tags: [] });
    deps.fileSystem.discover = async () => [scannedFile('/tmp/p/AGENTS.md', 'A')];
    deps.fileSystem.readText = async () => 'A';
    await scanProject(deps, project.id);
    deps.fileSystem.discover = async () => [];
    const result = await scanProject(deps, project.id);
    expect(result.stats.deleted).toBe(1);
    expect((await listAgentFiles(deps, project.id))[0]?.exists).toBe(false);
  });

  it('比较两份文件内容产生行级差异', async () => {
    const deps = createMemoryDeps();
    const project = await addProject(deps, { name: 'P', note: '', rootPath: '/tmp/p', tags: [] });
    deps.fileSystem.discover = async () => [
      scannedFile('/tmp/p/AGENTS.md', 'A'),
      scannedFile('/tmp/p/sub/AGENTS.md', 'B'),
    ];
    deps.fileSystem.readText = async (path) => (path.includes('sub') ? 'B' : 'A');
    await scanProject(deps, project.id);
    const files = await listAgentFiles(deps, project.id);
    const first = files.find((file) => file.path === '/tmp/p/AGENTS.md');
    const second = files.find((file) => file.path === '/tmp/p/sub/AGENTS.md');
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    const lines = await compareAgentFiles(deps, first?.id ?? '', second?.id ?? '');
    expect(lines.some((line) => line.kind === 'removed')).toBe(true);
    expect(lines.some((line) => line.kind === 'added')).toBe(true);
  });

  it('编辑文件写回真实路径并追加新版本', async () => {
    const deps = createMemoryDeps();
    const project = await addProject(deps, { name: 'P', note: '', rootPath: '/tmp/p', tags: [] });
    deps.fileSystem.discover = async () => [scannedFile('/tmp/p/AGENTS.md', 'A')];
    deps.fileSystem.readText = async () => 'A';
    await scanProject(deps, project.id);
    const fileId = (await listAgentFiles(deps, project.id))[0]?.id ?? '';

    let written = '';
    deps.fileSystem.writeText = async (path, content) => {
      expect(path).toBe('/tmp/p/AGENTS.md');
      written = content;
    };
    deps.fileSystem.discover = async () => [scannedFile('/tmp/p/AGENTS.md', 'B')];
    deps.fileSystem.readText = async () => 'B';

    expect(await updateAgentFile(deps, fileId, 'B')).toBe('B');
    expect(written).toBe('B');
    expect((await readAgentFile(deps, fileId)).versions.length).toBe(2);
  });
});
