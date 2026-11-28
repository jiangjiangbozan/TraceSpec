import { describe, expect, it } from 'vitest';
import type { ProjectRecord } from '@tracespec/domain';
import {
  addProject,
  reconcileProjectPaths,
  relocateProject,
  softDeleteProject,
  type ProjectUseCaseDependencies,
} from '../src/project-use-cases.js';
import { createMemoryDeps } from './support/memory-deps.js';

describe('project use cases', () => {
  it('添加项目写入初始路径历史', async () => {
    const deps = createMemoryDeps();
    const project = await addProject(deps, { name: 'P', note: '', rootPath: '/tmp/p', tags: [] });
    expect(project.status).toBe('active');
    expect((await deps.projects.listPathHistory(project.id))[0]?.reason).toBe('registered');
  });

  it('软删除保留数据且不再可扫描', async () => {
    const deps = createMemoryDeps();
    const project = await addProject(deps, { name: 'P', note: '', rootPath: '/tmp/p', tags: [] });
    await softDeleteProject(deps, project.id);
    const stored = await deps.projects.get(project.id);
    expect(stored?.status).toBe('deleted');
    expect(stored?.deletedAt).not.toBeNull();
  });

  it('路径失效时标记 path_missing 而非删除', async () => {
    const deps = createMemoryDeps();
    const project = await addProject(deps, { name: 'P', note: '', rootPath: '/tmp/p', tags: [] });
    deps.fileSystem.existingPaths.clear();
    const changed = await reconcileProjectPaths(deps);
    expect(changed).toHaveLength(1);
    expect(changed[0]?.status).toBe('path_missing');
    expect((await deps.projects.get(project.id))?.status).toBe('path_missing');
  });

  it('重新定位写入历史并恢复 active', async () => {
    const deps = createMemoryDeps();
    const project = await addProject(deps, { name: 'P', note: '', rootPath: '/tmp/p', tags: [] });
    deps.fileSystem.existingPaths.add('/tmp/new');
    const updated: ProjectRecord = await relocateProject(deps, project.id, '/tmp/new');
    expect(updated.rootPath).toBe('/tmp/new');
    const history = await deps.projects.listPathHistory(project.id);
    expect(history.some((entry) => entry.reason === 'manual_relocate')).toBe(true);
  });

  it('不存在的目录拒绝添加', async () => {
    const deps: ProjectUseCaseDependencies = createMemoryDeps();
    await expect(
      addProject(deps, { name: 'P', note: '', rootPath: '/missing', tags: [] }),
    ).rejects.toThrow('PROJECT_ROOT_NOT_DIRECTORY');
  });
});
