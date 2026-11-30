/**
 * AGENTS 文件扫描与比较用例。
 *
 * 需求：发现/修改/删除事件可追溯；快照按归一化哈希去重；
 * 任意两文件原文比较；展示父级作用域链。
 */

import {
  diffLines,
  findParentScopePaths,
  isAgentFileName,
  isProjectScannable,
  toLevel,
  toScopeRoot,
  type AgentFileEventRecord,
  type AgentFileRecord,
  type AgentSnapshotRecord,
  type DiffLine,
  type ProjectRecord,
  type ScanStats,
} from '@tracespec/domain';
import type {
  AgentRepositoryPort,
  ClockPort,
  FileSystemPort,
  IdGeneratorPort,
  ProjectRepositoryPort,
  ScannedFile,
} from './ports.js';

/** 文件用例依赖。 */
export interface AgentUseCaseDependencies {
  readonly agents: AgentRepositoryPort;
  readonly clock: ClockPort;
  readonly excludedDirectories: readonly string[];
  readonly fileSystem: FileSystemPort;
  readonly ids: IdGeneratorPort;
  readonly projects: ProjectRepositoryPort;
}

/** 单项目扫描结果。 */
export interface ScanResult {
  readonly errors: readonly string[];
  readonly projectId: string;
  readonly stats: ScanStats;
}

/**
 * 扫描一个项目的 AGENTS 文件。
 *
 * - 新文件：写索引与首份快照，产生 added 事件。
 * - 内容变化：追加新版本，保留旧快照，产生 modified 事件。
 * - 消失文件：标记 exists=false，产生 deleted 事件，不删除历史。
 */
export async function scanProject(deps: AgentUseCaseDependencies, projectId: string): Promise<ScanResult> {
  const project = await deps.projects.get(projectId);
  if (project === null || !isProjectScannable(project)) {
    throw new Error('PROJECT_NOT_SCANNABLE');
  }
  const startedAt = deps.clock.now();
  const found = await deps.fileSystem.discover(project.rootPath, deps.excludedDirectories);
  const stats = await applyDiscoveredFiles(deps, project, found);
  const deleted = await markMissingFiles(deps, project, found);
  const result: ScanResult = { errors: [], projectId, stats: { ...stats, deleted } };
  await persistScanResult(deps, project, result, startedAt);
  return result;
}

/** 写扫描运行记录并更新项目最后扫描时间。 */
async function persistScanResult(
  deps: AgentUseCaseDependencies,
  project: ProjectRecord,
  result: ScanResult,
  startedAt: string,
): Promise<void> {
  const now = deps.clock.now();
  await deps.agents.addScanRun({
    errors: JSON.stringify(result.errors),
    finishedAt: now,
    id: deps.ids.next(),
    kind: 'full',
    projectId: result.projectId,
    startedAt,
    stats: JSON.stringify(result.stats),
    status: 'ok',
  });
  await deps.projects.update({ ...project, lastScanAt: now, updatedAt: now });
}

/** 逐个处理发现的文件。 */
async function applyDiscoveredFiles(
  deps: AgentUseCaseDependencies,
  project: ProjectRecord,
  found: readonly ScannedFile[],
): Promise<Omit<ScanStats, 'deleted'>> {
  const result = { added: 0, modified: 0, moved: 0, scanned: found.length };
  for (const file of found) {
    if (!isAgentFileName(file.fileName)) {
      continue;
    }
    const existing = await deps.agents.getFileByPath(project.id, file.absolutePath);
    if (existing === null) {
      await createFileWithSnapshot(deps, project, file);
      result.added += 1;
      continue;
    }
    if (existing.rawSha256 !== file.fingerprint.rawSha256) {
      await appendVersion(deps, existing, file);
      result.modified += 1;
    }
  }
  return result;
}

/** 新建文件索引和首份快照。 */
async function createFileWithSnapshot(
  deps: AgentUseCaseDependencies,
  project: ProjectRecord,
  file: ScannedFile,
): Promise<void> {
  const now = deps.clock.now();
  const record = toAgentFileRecord(deps.ids.next(), project.id, file, now);
  const snapshotId = await ensureSnapshot(deps, file, now);
  await deps.agents.addFile(record);
  await deps.agents.addVersion({
    capturedAt: now,
    fileId: record.id,
    id: deps.ids.next(),
    snapshotId,
  });
  await addEvent(deps, project.id, 'added', file.absolutePath, now);
}

/** 将扫描文件映射为索引记录。 */
function toAgentFileRecord(
  id: string,
  projectId: string,
  file: ScannedFile,
  now: string,
): AgentFileRecord {
  return {
    createdAt: now,
    exists: true,
    excluded: false,
    fileName: file.fileName,
    id,
    lastScanAt: now,
    level: toLevel(file.relPath),
    normalizedSha256: file.fingerprint.normalizedSha256,
    path: file.absolutePath,
    projectId,
    rawSha256: file.fingerprint.rawSha256,
    relPath: file.relPath,
    scopeRoot: toScopeRoot(file.relPath),
    sizeBytes: file.fingerprint.sizeBytes,
    updatedAt: now,
  };
}

/** 内容变化时追加版本，不覆盖历史。 */
async function appendVersion(
  deps: AgentUseCaseDependencies,
  existing: AgentFileRecord,
  file: ScannedFile,
): Promise<void> {
  const now = deps.clock.now();
  const snapshotId = await ensureSnapshot(deps, file, now);
  const updated: AgentFileRecord = {
    ...existing,
    exists: true,
    lastScanAt: now,
    normalizedSha256: file.fingerprint.normalizedSha256,
    rawSha256: file.fingerprint.rawSha256,
    sizeBytes: file.fingerprint.sizeBytes,
    updatedAt: now,
  };
  await deps.agents.updateFile(updated);
  await deps.agents.addVersion({
    capturedAt: now,
    fileId: existing.id,
    id: deps.ids.next(),
    snapshotId,
  });
  await addEvent(deps, existing.projectId, 'modified', file.absolutePath, now);
}

/** 归一化哈希不存在时写入新快照。 */
async function ensureSnapshot(deps: AgentUseCaseDependencies, file: ScannedFile, now: string): Promise<string> {
  const existing = await deps.agents.getSnapshot(file.fingerprint.normalizedSha256);
  if (existing !== null) {
    return existing.id;
  }
  const content = await deps.fileSystem.readText(file.absolutePath);
  const snapshot: AgentSnapshotRecord = {
    bom: file.fingerprint.bom,
    content,
    createdAt: now,
    encoding: file.fingerprint.encoding,
    id: deps.ids.next(),
    newlineStyle: file.fingerprint.newlineStyle,
    normalizedSha256: file.fingerprint.normalizedSha256,
    rawSha256: file.fingerprint.rawSha256,
  };
  await deps.agents.addSnapshot(snapshot);
  return snapshot.id;
}

/** 扫描中消失的文件标记为已删除，保留索引与快照。 */
async function markMissingFiles(
  deps: AgentUseCaseDependencies,
  project: ProjectRecord,
  found: readonly ScannedFile[],
): Promise<number> {
  const foundPaths = new Set(found.map((file) => file.absolutePath));
  const existingFiles = await deps.agents.listFiles(project.id);
  const missing = existingFiles.filter((file) => file.exists && !foundPaths.has(file.path));
  const now = deps.clock.now();
  for (const file of missing) {
    await deps.agents.updateFile({ ...file, exists: false, updatedAt: now });
    await addEvent(deps, project.id, 'deleted', file.path, now);
  }
  return missing.length;
}

/** 写入文件事件。 */
async function addEvent(
  deps: AgentUseCaseDependencies,
  projectId: string,
  kind: AgentFileEventRecord['kind'],
  path: string,
  now: string,
): Promise<void> {
  const event: AgentFileEventRecord = {
    confidence: null,
    detectedAt: now,
    id: deps.ids.next(),
    kind,
    newPath: null,
    oldPath: null,
    path,
    projectId,
  };
  await deps.agents.addEvent(event);
}

/** 列出项目下所有 AGENTS 文件。 */
export async function listAgentFiles(deps: AgentUseCaseDependencies, projectId: string): Promise<readonly AgentFileRecord[]> {
  return deps.agents.listFiles(projectId);
}

/** 读取文件内容与其历史版本。 */
export async function readAgentFile(
  deps: AgentUseCaseDependencies,
  fileId: string,
): Promise<{ content: string; file: AgentFileRecord; versions: readonly AgentSnapshotRecord[] }> {
  const file = await deps.agents.getFile(fileId);
  if (file === null) {
    throw new Error('AGENT_FILE_NOT_FOUND');
  }
  const versions = await deps.agents.listVersions(fileId);
  const latest = versions.find((version) => version.normalizedSha256 === file.normalizedSha256);
  const content = latest?.content ?? (await deps.fileSystem.readText(file.path));
  return { content, file, versions };
}

/** 比较两个文件的内容，输出行级差异。 */
export async function compareAgentFiles(
  deps: AgentUseCaseDependencies,
  leftId: string,
  rightId: string,
): Promise<readonly DiffLine[]> {
  const left = await readAgentFile(deps, leftId);
  const right = await readAgentFile(deps, rightId);
  return diffLines(left.content, right.content);
}

/** 列出文件的父级作用域链。 */
export async function listScopeChain(
  deps: AgentUseCaseDependencies,
  fileId: string,
): Promise<readonly AgentFileRecord[]> {
  const file = await deps.agents.getFile(fileId);
  if (file === null) {
    throw new Error('AGENT_FILE_NOT_FOUND');
  }
  const siblings = await deps.agents.listFiles(file.projectId);
  const parentPaths = findParentScopePaths(file.relPath, siblings.map((item) => item.relPath));
  return parentPaths
    .map((path) => siblings.find((item) => item.relPath === path))
    .filter((item): item is AgentFileRecord => item !== undefined);
}

/** 列出项目文件事件。 */
export async function listFileEvents(deps: AgentUseCaseDependencies, projectId: string): Promise<readonly AgentFileEventRecord[]> {
  return deps.agents.listEvents(projectId);
}

/**
 * 编辑规范文件并追加快照。
 *
 * 需求：只写已登记文件的路径；写盘后重新扫描该项目，
 * 由既有扫描流程生成版本与事件，不另造一套写入逻辑。
 */
export async function updateAgentFile(
  deps: AgentUseCaseDependencies,
  fileId: string,
  content: string,
): Promise<string> {
  const file = await deps.agents.getFile(fileId);
  if (file === null) {
    throw new Error('AGENT_FILE_NOT_FOUND');
  }
  await deps.fileSystem.writeText(file.path, content);
  await scanProject(deps, file.projectId);
  return content;
}
