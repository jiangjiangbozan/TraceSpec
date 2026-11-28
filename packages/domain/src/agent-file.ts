/**
 * AGENTS 文件领域模型。
 *
 * 需求：同一目录可能有大小写变体；内容哈希需区分原始字节与归一化结果；
 * 文件删除、移动都必须保留历史证据，因此文件记录带 exists 与事件类型。
 */

/** 文件内容层级。 */
export type AgentFileLevel = 'nested' | 'root';

/** 文件变更事件类型。 */
export type FileEventKind = 'added' | 'deleted' | 'modified' | 'move_candidate';

/** 置信度，用于移动候选。 */
export type Confidence = 'high' | 'low';

/** 扫描得到的原始文件指纹。 */
export interface FileFingerprint {
  readonly bom: boolean;
  readonly encoding: string;
  readonly modifiedAt: string;
  readonly newlineStyle: string;
  readonly normalizedSha256: string;
  readonly rawSha256: string;
  readonly sizeBytes: number;
}

/** AGENTS 文件索引记录。 */
export interface AgentFileRecord {
  readonly createdAt: string;
  readonly exists: boolean;
  readonly excluded: boolean;
  readonly fileName: string;
  readonly id: string;
  readonly lastScanAt: string | null;
  readonly level: AgentFileLevel;
  readonly normalizedSha256: string;
  readonly path: string;
  readonly projectId: string;
  readonly rawSha256: string;
  readonly relPath: string;
  readonly scopeRoot: string;
  readonly sizeBytes: number;
  readonly updatedAt: string;
}

/** 文件内容快照，按归一化哈希去重。 */
export interface AgentSnapshotRecord {
  readonly bom: boolean;
  readonly content: string;
  readonly createdAt: string;
  readonly encoding: string;
  readonly id: string;
  readonly newlineStyle: string;
  readonly normalizedSha256: string;
  readonly rawSha256: string;
}

/** 文件版本关联。 */
export interface AgentFileVersionRecord {
  readonly capturedAt: string;
  readonly fileId: string;
  readonly id: string;
  readonly snapshotId: string;
}

/** 文件变更事件。 */
export interface AgentFileEventRecord {
  readonly confidence: Confidence | null;
  readonly detectedAt: string;
  readonly id: string;
  readonly kind: FileEventKind;
  readonly newPath: string | null;
  readonly oldPath: string | null;
  readonly path: string;
  readonly projectId: string;
}

/** 扫描结果统计。 */
export interface ScanStats {
  readonly added: number;
  readonly deleted: number;
  readonly modified: number;
  readonly moved: number;
  readonly scanned: number;
}

/** 匹配 AGENTS 文件名（不区分大小写）。 */
export function isAgentFileName(fileName: string): boolean {
  return fileName.toLowerCase() === 'agents.md';
}

/** 计算目录层级：根目录下的文件为 root，其余为 nested。 */
export function toLevel(relPath: string): AgentFileLevel {
  return relPath.includes('/') ? 'nested' : 'root';
}

/** 计算文件的作用域根：其所在目录。 */
export function toScopeRoot(relPath: string): string {
  const index = relPath.lastIndexOf('/');
  return index === -1 ? '' : relPath.slice(0, index);
}
