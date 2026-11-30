/**
 * IPC 入口层：参数校验、调用 Core、返回结果。
 *
 * 需求：不写业务规则；所有输入用 Zod 在边界校验；
 * 校验失败抛出明确错误，不把原始数据暴露给 Renderer。
 */

import { app, dialog, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { ZodType } from 'zod';
import {
  AddProjectRequestSchema,
  CompareFilesRequestSchema,
  GitAnalyzeConfigSchema,
  GenerateReportRequestSchema,
  IdRequestSchema,
  WriteAgentFileRequestSchema,
  RelocateProjectRequestSchema,
} from '@tracespec/contracts';
import { z } from 'zod';
import type { Core } from '@tracespec/adapters-node';
import { IPC_CHANNELS } from './ipc-channels';

/** 注册全部 IPC 处理器。 */
export function registerIpc(core: Core): void {
  registerNoPayload(IPC_CHANNELS.PROJECT_SELECT_DIRECTORY, selectDirectory);
  register(IPC_CHANNELS.PROJECT_ADD, AddProjectRequestSchema, (payload) => core.projects.add(payload));
  registerNoPayload(IPC_CHANNELS.PROJECT_LIST, () => core.projects.list());
  register(IPC_CHANNELS.PROJECT_REMOVE, IdRequestSchema, (payload) => core.projects.remove(payload.id));
  register(IPC_CHANNELS.PROJECT_RELOCATE, RelocateProjectRequestSchema, (payload) =>
    core.projects.relocate(payload.id, payload.rootPath),
  );
  register(IPC_CHANNELS.AGENT_SCAN, IdRequestSchema, (payload) => core.agents.scan(payload.id));
  register(IPC_CHANNELS.AGENT_LIST, IdRequestSchema, (payload) => core.agents.list(payload.id));
  register(IPC_CHANNELS.AGENT_READ, IdRequestSchema, (payload) => core.agents.read(payload.id));
  register(IPC_CHANNELS.AGENT_WRITE, WriteAgentFileRequestSchema, (payload) =>
    core.agents.write(payload.id, payload.content),
  );
  register(IPC_CHANNELS.AGENT_COMPARE, CompareFilesRequestSchema, (payload) =>
    core.agents.compare(payload.leftId, payload.rightId),
  );
  register(IPC_CHANNELS.AGENT_SCOPE, IdRequestSchema, (payload) => core.agents.scope(payload.id));
  register(IPC_CHANNELS.AGENT_EVENTS, IdRequestSchema, (payload) => core.agents.events(payload.id));
  registerNoPayload(IPC_CHANNELS.DATA_LOCATION, async () => core.location);
  registerNoPayload(IPC_CHANNELS.GIT_ENVIRONMENT, () => core.git.inspect());
  registerNoPayload(IPC_CHANNELS.GIT_CONTRIBUTORS, () => core.git.listContributors());
  register(IPC_CHANNELS.GIT_CONTRIBUTOR_ADD, z.object({ displayName: z.string().min(1) }), (payload) =>
    core.git.addContributor(payload.displayName),
  );
  register(IPC_CHANNELS.GIT_DETECT_REPOSITORY, z.object({ path: z.string().min(1) }), (payload) =>
    core.git.detectRepository(payload.path),
  );
  register(IPC_CHANNELS.GIT_ANALYZE, GitAnalyzeConfigSchema, (payload) => core.git.analyze(payload));
  registerNoPayload(IPC_CHANNELS.REPORT_LIST, () => core.reports.list());
  register(IPC_CHANNELS.REPORT_DETAIL, IdRequestSchema, (payload) => core.reports.detail(payload.id));
  register(IPC_CHANNELS.REPORT_GENERATE, GenerateReportRequestSchema, (payload) =>
    core.reports.generate(payload.analysisRunId, payload.title),
  );
}

/** 注册无载荷处理器。 */
function registerNoPayload(channel: string, handler: () => Promise<unknown>): void {
  ipcMain.handle(channel, async () => {
    try {
      return await handler();
    } catch (error) {
      writeIpcError(channel, error);
      throw error;
    }
  });
}

/** 校验输入并注册带载荷处理器。 */
function register<TPayload>(
  channel: string,
  schema: ZodType<TPayload>,
  handler: (payload: TPayload) => Promise<unknown>,
): void {
  ipcMain.handle(channel, async (_event, raw: unknown) => {
    try {
      return await handler(schema.parse(raw));
    } catch (error) {
      writeIpcError(channel, error);
      throw error;
    }
  });
}

/** 记录 IPC 失败详情，避免 Renderer 只看到笼统的「加载失败」。 */
function writeIpcError(channel: string, error: unknown): void {
  const detail = error instanceof Error ? error.stack ?? error.message : String(error);
  const logPath = path.join(app.getPath('userData'), 'ipc-error.log');
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  fs.appendFileSync(logPath, `${new Date().toISOString()} ${channel}\n${detail}\n`, 'utf8');
}

/** 打开系统目录选择器；返回 null 表示用户取消。 */
async function selectDirectory(): Promise<string | null> {
  const result = await dialog.showOpenDialog({ properties: ['openDirectory'] });
  return result.canceled ? null : (result.filePaths[0] ?? null);
}
