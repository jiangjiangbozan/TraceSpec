/**
 * 数据目录解析。
 *
 * 需求：installed 与 portable 两种模式；CLI 用户目录优先方案 A。
 * 本适配器只负责定位，不创建业务数据。
 */

import os from 'node:os';
import path from 'node:path';

/** 数据目录模式。 */
export type DataMode = 'cli' | 'installed' | 'portable';

/** 解析结果。 */
export interface DataLocation {
  readonly credentials: string;
  readonly database: string;
  readonly mode: DataMode;
  readonly root: string;
}

/** 从环境变量或显式配置解析数据目录。 */
export function resolveDataLocation(options: {
  cliDataDir?: string;
  envDataDir?: string;
  portableRoot?: string;
}): DataLocation {
  const root = options.cliDataDir ?? options.envDataDir ?? options.portableRoot ?? defaultInstalledRoot();
  const mode: DataMode = options.portableRoot !== undefined && options.cliDataDir === undefined && options.envDataDir === undefined
    ? 'portable'
    : 'cli';
  return {
    credentials: path.join(root, 'credentials'),
    database: path.join(root, 'tracespec.db'),
    mode,
    root,
  };
}

/** 按平台返回系统用户数据目录。 */
function defaultInstalledRoot(): string {
  const appName = 'TraceSpec';
  if (process.platform === 'win32') {
    return path.join(process.env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming'), appName);
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', appName);
  }
  return path.join(process.env.XDG_CONFIG_HOME ?? path.join(os.homedir(), '.config'), appName);
}
