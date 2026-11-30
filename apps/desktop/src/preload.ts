/**
 * Preload 白名单 API。
 *
 * 需求：Renderer 不拿 Node 能力，只通过 contextBridge 访问明确列出的方法；
 * 通道名来自共享常量，不在此重复字面量。
 */

import { contextBridge, ipcRenderer } from 'electron';
import type {
  AddProjectRequest,
  AgentContentDto,
  AgentFileDto,
  AgentFileEventDto,
  CompareFilesRequest,
  DataLocationDto,
  DiffLineDto,
  GitAnalyzeConfigDto,
  GitAnalysisResultDto,
  GitEnvironmentDto,
  IdRequest,
  GenerateReportRequest,
  ProjectDto,
  RelocateProjectRequest,
  ReportDetailDto,
  ReportDto,
  WriteAgentFileRequest,
  RepositoryDetectionDto,
  ScanResultDto,
} from '@tracespec/contracts';
import { IPC_CHANNELS } from './ipc-channels';

/** Renderer 可见的桌面 API。 */
export interface DesktopApiContract {
  agents: {
    compare(request: CompareFilesRequest): Promise<readonly DiffLineDto[]>;
    events(request: IdRequest): Promise<readonly AgentFileEventDto[]>;
    list(request: IdRequest): Promise<readonly AgentFileDto[]>;
    read(request: IdRequest): Promise<AgentContentDto>;
    scan(request: IdRequest): Promise<ScanResultDto>;
    scope(request: IdRequest): Promise<readonly AgentFileDto[]>;
    write(request: WriteAgentFileRequest): Promise<string>;
  };
  projects: {
    add(request: AddProjectRequest): Promise<ProjectDto>;
    list(): Promise<readonly ProjectDto[]>;
    relocate(request: RelocateProjectRequest): Promise<ProjectDto>;
    remove(request: IdRequest): Promise<void>;
    selectDirectory(): Promise<string | null>;
  };
  git: {
    analyze(config: GitAnalyzeConfigDto): Promise<GitAnalysisResultDto>;
    contributors(): Promise<readonly { displayName: string; id: string }[]>;
    detectRepository(path: string): Promise<RepositoryDetectionDto>;
    environment(): Promise<GitEnvironmentDto>;
    addContributor(displayName: string): Promise<{ displayName: string; id: string }>;
  };
  reports: {
    detail(request: IdRequest): Promise<ReportDetailDto>;
    generate(request: GenerateReportRequest): Promise<ReportDto>;
    list(): Promise<readonly ReportDto[]>;
  };
  settings: {
    dataLocation(): Promise<DataLocationDto>;
  };
}

/** IPC 返回的唯一类型边界。 */
function invoke<T>(channel: string, payload?: unknown): Promise<T> {
  return payload === undefined ? ipcRenderer.invoke(channel) : ipcRenderer.invoke(channel, payload);
}

/** 暴露给 Renderer 的 API 实例。 */
const api: DesktopApiContract = {
  agents: {
    compare: (request) => invoke(IPC_CHANNELS.AGENT_COMPARE, request),
    events: (request) => invoke(IPC_CHANNELS.AGENT_EVENTS, request),
    list: (request) => invoke(IPC_CHANNELS.AGENT_LIST, request),
    read: (request) => invoke(IPC_CHANNELS.AGENT_READ, request),
    scan: (request) => invoke(IPC_CHANNELS.AGENT_SCAN, request),
    scope: (request) => invoke(IPC_CHANNELS.AGENT_SCOPE, request),
    write: (request) => invoke(IPC_CHANNELS.AGENT_WRITE, request),
  },
  projects: {
    add: (request) => invoke(IPC_CHANNELS.PROJECT_ADD, request),
    list: () => invoke(IPC_CHANNELS.PROJECT_LIST),
    relocate: (request) => invoke(IPC_CHANNELS.PROJECT_RELOCATE, request),
    remove: (request) => invoke(IPC_CHANNELS.PROJECT_REMOVE, request),
    selectDirectory: () => invoke(IPC_CHANNELS.PROJECT_SELECT_DIRECTORY),
  },
  git: {
    addContributor: (displayName) => invoke(IPC_CHANNELS.GIT_CONTRIBUTOR_ADD, { displayName }),
    analyze: (config) => invoke(IPC_CHANNELS.GIT_ANALYZE, config),
    contributors: () => invoke(IPC_CHANNELS.GIT_CONTRIBUTORS),
    detectRepository: (path) => invoke(IPC_CHANNELS.GIT_DETECT_REPOSITORY, { path }),
    environment: () => invoke(IPC_CHANNELS.GIT_ENVIRONMENT),
  },
  reports: {
    detail: (request) => invoke(IPC_CHANNELS.REPORT_DETAIL, request),
    generate: (request) => invoke(IPC_CHANNELS.REPORT_GENERATE, request),
    list: () => invoke(IPC_CHANNELS.REPORT_LIST),
  },
  settings: {
    dataLocation: () => invoke(IPC_CHANNELS.DATA_LOCATION),
  },
};

contextBridge.exposeInMainWorld('desktopAPI', api);
