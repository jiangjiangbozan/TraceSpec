/**
 * 文件系统适配器：递归发现 AGENTS 文件并计算双哈希。
 *
 * 需求：默认不跟随符号链接；排除目录可配置；同目录大小写变体不静默覆盖；
 * 扫描深度与文件大小设上限。
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { isAgentFileName, type FileFingerprint } from '@tracespec/domain';
import type { FileSystemPort, ScannedFile } from '@tracespec/application';

/** 扫描深度上限，防止异常目录结构导致无限遍历。 */
const MAX_SCAN_DEPTH = 20;

/** 单文件大小上限（字节）。 */
const MAX_FILE_BYTES = 2 * 1024 * 1024;

/** 归一化换行符，避免 CRLF 与 LF 造成整文件差异。 */
function normalizeContent(content: string): string {
  return content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

/** 从字节计算指纹。 */
function toFingerprint(bytes: Buffer, modifiedAt: string): FileFingerprint {
  const content = bytes.toString('utf8');
  const normalized = normalizeContent(content);
  return {
    bom: bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])),
    encoding: 'utf-8',
    modifiedAt,
    newlineStyle: content.includes('\r\n') ? 'crlf' : 'lf',
    normalizedSha256: crypto.createHash('sha256').update(normalized, 'utf8').digest('hex'),
    rawSha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    sizeBytes: bytes.length,
  };
}

/** 递归扫描目录。 */
async function walk(
  rootPath: string,
  currentDir: string,
  excluded: readonly string[],
  depth: number,
  result: ScannedFile[],
): Promise<void> {
  if (depth > MAX_SCAN_DEPTH || excluded.includes(path.basename(currentDir).toLowerCase())) {
    return;
  }
  const entries = await fs.readdir(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isSymbolicLink()) {
      continue;
    }
    const absolute = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      await walk(rootPath, absolute, excluded, depth + 1, result);
      continue;
    }
    if (entry.isFile() && isAgentFileName(entry.name)) {
      const stat = await fs.stat(absolute);
      if (stat.size > MAX_FILE_BYTES) {
        throw new Error(`FILE_TOO_LARGE: ${absolute}`);
      }
      const bytes = await fs.readFile(absolute);
      result.push({
        absolutePath: absolute,
        fileName: entry.name,
        fingerprint: toFingerprint(bytes, stat.mtime.toISOString()),
        relPath: path.relative(rootPath, absolute).split(path.sep).join('/'),
      });
    }
  }
}

/** 文件系统适配器。 */
export class NodeFileSystem implements FileSystemPort {
  async discover(rootPath: string, excludedDirectories: readonly string[]): Promise<readonly ScannedFile[]> {
    const result: ScannedFile[] = [];
    await walk(rootPath, rootPath, excludedDirectories.map((item) => item.toLowerCase()), 0, result);
    return result;
  }

  async isDirectory(target: string): Promise<boolean> {
    try {
      return (await fs.stat(target)).isDirectory();
    } catch {
      return false;
    }
  }

  async readText(absolutePath: string): Promise<string> {
    const bytes = await fs.readFile(absolutePath);
    return bytes.toString('utf8');
  }

  async writeText(absolutePath: string, content: string): Promise<void> {
    await fs.writeFile(absolutePath, content, 'utf8');
  }
}
