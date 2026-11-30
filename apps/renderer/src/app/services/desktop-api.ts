/**
 * Renderer 桌面 API 服务。
 *
 * 需求：组件不直接访问 window，不直接 invoke；请求集中在服务层；
 * API 缺失时抛出明确错误，不静默降级。
 */

import { Injectable } from '@angular/core';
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

/** 与 Preload 暴露的 API 一致。 */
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

declare global {
  interface Window {
    desktopAPI: DesktopApiContract;
  }
}

/** 桌面 API 注入服务。 */
@Injectable({ providedIn: 'root' })
export class DesktopApi {
  /** 项目请求。 */
  get projects(): DesktopApiContract['projects'] {
    return this.api.projects;
  }

  /** AGENTS 请求。 */
  get agents(): DesktopApiContract['agents'] {
    return this.api.agents;
  }

  /** Git 请求。 */
  get git(): DesktopApiContract['git'] {
    return this.api.git;
  }

  /** 报告请求。 */
  get reports(): DesktopApiContract['reports'] {
    return this.api.reports;
  }

  /** 设置请求。 */
  get settings(): DesktopApiContract['settings'] {
    return this.api.settings;
  }

  /** 读取全局 API，缺失时报错。 */
  private get api(): DesktopApiContract {
    const api = window.desktopAPI;
    if (api === undefined) {
      throw new Error('DESKTOP_API_UNAVAILABLE');
    }
    return api;
  }
}
