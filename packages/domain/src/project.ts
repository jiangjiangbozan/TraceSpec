/**
 * 项目登记领域模型。
 *
 * 需求：项目路径可变，删除登记不等于删除数据，因此 UUID 与路径分离，
 * 并用 status 表达路径状态与软删除。
 */

/** 项目生命周期状态。 */
export type ProjectStatus = 'active' | 'deleted' | 'path_missing';

/** 路径历史记录的原因。 */
export type PathHistoryReason = 'manual_relocate' | 'move_candidate_confirmed' | 'registered';

/** 项目登记记录。字段按字母序排列，便于评审。 */
export interface ProjectRecord {
  readonly createdAt: string;
  readonly deletedAt: string | null;
  readonly id: string;
  readonly lastScanAt: string | null;
  readonly name: string;
  readonly note: string;
  readonly rootPath: string;
  readonly status: ProjectStatus;
  readonly tags: readonly string[];
  readonly updatedAt: string;
}

/** 项目路径历史，用于回答"这个项目以前在哪里"。 */
export interface ProjectPathHistoryRecord {
  readonly confirmed: boolean;
  readonly detectedAt: string;
  readonly id: string;
  readonly path: string;
  readonly projectId: string;
  readonly reason: PathHistoryReason;
}

/** 用户授权的扫描根目录。 */
export interface WorkspaceRootRecord {
  readonly authorizedAt: string;
  readonly enabled: boolean;
  readonly fsCaseSensitive: boolean;
  readonly id: string;
  readonly path: string;
}

/** 判断项目登记是否可被扫描。 */
export function isProjectScannable(project: ProjectRecord): boolean {
  return project.status === 'active';
}

/** 新建项目登记的初始状态。 */
export function createProject(input: {
  id: string;
  name: string;
  note: string;
  now: string;
  rootPath: string;
  tags: readonly string[];
}): ProjectRecord {
  return {
    createdAt: input.now,
    deletedAt: null,
    id: input.id,
    lastScanAt: null,
    name: input.name,
    note: input.note,
    rootPath: input.rootPath,
    status: 'active',
    tags: [...input.tags],
    updatedAt: input.now,
  };
}
