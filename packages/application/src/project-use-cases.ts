/**
 * 项目登记用例。
 *
 * 需求：添加、软删除、重新定位、路径失效与候选发现；
 * 所有时间由 ClockPort 提供，所有标识由 IdGeneratorPort 提供。
 */

import { createProject, isProjectScannable, type ProjectRecord } from '@tracespec/domain';
import type { ClockPort, FileSystemPort, IdGeneratorPort, ProjectRepositoryPort } from './ports.js';

/** 项目用例依赖。 */
export interface ProjectUseCaseDependencies {
  readonly clock: ClockPort;
  readonly fileSystem: FileSystemPort;
  readonly ids: IdGeneratorPort;
  readonly projects: ProjectRepositoryPort;
}

/** 添加项目请求。 */
export interface AddProjectInput {
  readonly name: string;
  readonly note: string;
  readonly rootPath: string;
  readonly tags: readonly string[];
}

/** 新建项目登记并写入初始路径历史。 */
export async function addProject(deps: ProjectUseCaseDependencies, input: AddProjectInput): Promise<ProjectRecord> {
  const isDirectory = await deps.fileSystem.isDirectory(input.rootPath);
  if (!isDirectory) {
    throw new Error('PROJECT_ROOT_NOT_DIRECTORY');
  }
  const now = deps.clock.now();
  const record = createProject({ ...input, id: deps.ids.next(), now });
  await deps.projects.add(record);
  await deps.projects.addPathHistory({
    confirmed: true,
    detectedAt: now,
    id: deps.ids.next(),
    path: input.rootPath,
    projectId: record.id,
    reason: 'registered',
  });
  return record;
}

/** 列出项目登记。 */
export async function listProjects(deps: ProjectUseCaseDependencies): Promise<readonly ProjectRecord[]> {
  return deps.projects.list();
}

/** 软删除项目登记，保留全部数据。 */
export async function softDeleteProject(deps: ProjectUseCaseDependencies, id: string): Promise<void> {
  await deps.projects.softDelete(id, deps.clock.now());
}

/** 重新定位项目路径，并记录历史。 */
export async function relocateProject(
  deps: ProjectUseCaseDependencies,
  id: string,
  rootPath: string,
): Promise<ProjectRecord> {
  const current = await deps.projects.get(id);
  if (current === null) {
    throw new Error('PROJECT_NOT_FOUND');
  }
  const isDirectory = await deps.fileSystem.isDirectory(rootPath);
  if (!isDirectory) {
    throw new Error('PROJECT_ROOT_NOT_DIRECTORY');
  }
  const now = deps.clock.now();
  const updated: ProjectRecord = { ...current, rootPath, status: 'active', updatedAt: now };
  await deps.projects.update(updated);
  await deps.projects.addPathHistory({
    confirmed: true,
    detectedAt: now,
    id: deps.ids.next(),
    path: rootPath,
    projectId: id,
    reason: 'manual_relocate',
  });
  return updated;
}

/** 启动时复核项目路径，失效则标记 path_missing，不删除记录。 */
export async function reconcileProjectPaths(deps: ProjectUseCaseDependencies): Promise<readonly ProjectRecord[]> {
  const projects = await deps.projects.list();
  const scannable = projects.filter(isProjectScannable);
  const updated: ProjectRecord[] = [];
  for (const project of scannable) {
    const exists = await deps.fileSystem.isDirectory(project.rootPath);
    if (exists) {
      continue;
    }
    const record: ProjectRecord = { ...project, status: 'path_missing', updatedAt: deps.clock.now() };
    await deps.projects.update(record);
    updated.push(record);
  }
  return updated;
}
