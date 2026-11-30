/**
 * Git 确定性分析页。
 *
 * 需求：检测 Git 环境、选择仓库与贡献者、配置时间/ref 范围、展示统计结果；
 * 组件只做展示与事件，请求走 DesktopApi 服务层。
 */

import { Component, inject, signal } from '@angular/core';
import type {
  ContributorDto,
  GitAnalysisResultDto,
  GitEnvironmentDto,
  RepositoryDetectionDto,
} from '@tracespec/contracts';
import { ZH_CN } from '../../i18n/zh-cn';
import { DesktopApi } from '../../services/desktop-api';

/** 分析表单字段。 */
interface AnalysisForm {
  readonly contributorProfileId: string;
  readonly dateEndExclusive: string;
  readonly dateMode: 'author' | 'committer';
  readonly dateStart: string;
  readonly includeLocalBranches: boolean;
  readonly includeRemoteTracking: boolean;
  readonly includeTags: boolean;
  readonly repositoryPath: string;
  readonly targetRefs: string;
}

/** Git 分析组件。 */
@Component({
  selector: 'app-git-analysis',
  imports: [],
  templateUrl: './git-analysis.html',
  styleUrl: './git-analysis.scss',
})
export class GitAnalysis {
  protected readonly text = ZH_CN.git;
  protected readonly actions = ZH_CN.actions;
  protected readonly errors = ZH_CN.errors;
  protected readonly labels = ZH_CN.labels;
  protected readonly environment = signal<GitEnvironmentDto | null>(null);
  protected readonly detection = signal<RepositoryDetectionDto | null>(null);
  protected readonly contributors = signal<readonly ContributorDto[]>([]);
  protected readonly result = signal<GitAnalysisResultDto | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly newContributor = signal('');

  protected readonly form = signal<AnalysisForm>({
    contributorProfileId: '',
    dateEndExclusive: '2026-12-01T00:00:00+08:00',
    dateMode: 'author',
    dateStart: '2026-11-01T00:00:00+08:00',
    includeLocalBranches: true,
    includeRemoteTracking: true,
    includeTags: false,
    repositoryPath: '',
    targetRefs: 'origin/main',
  });

  private readonly api = inject(DesktopApi);

  constructor() {
    void this.loadEnvironment();
  }

  /** 加载 Git 环境与贡献者列表。 */
  protected async loadEnvironment(): Promise<void> {
    try {
      const [environment, contributors] = await Promise.all([
        this.api.git.environment(),
        this.api.git.contributors(),
      ]);
      this.environment.set(environment);
      this.contributors.set(contributors);
      this.error.set(null);
    } catch (error) {
      this.error.set(`${ZH_CN.errors.loadFailed} ${this.errorMessage(error)}`);
    }
  }

  /** 提取错误消息，不吞掉具体原因。 */
  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  /** 更新表单字段。 */
  protected update(changes: Partial<AnalysisForm>): void {
    this.form.set({ ...this.form(), ...changes });
  }

  /** 从输入事件读取文本值。 */
  private readInputValue(event: Event): string {
    const target = event.target;
    return target instanceof HTMLInputElement ? target.value : '';
  }

  /** 输入仓库路径。 */
  protected onPathInput(event: Event): void {
    this.update({ repositoryPath: this.readInputValue(event) });
  }

  /** 输入开始时间。 */
  protected onStartInput(event: Event): void {
    this.update({ dateStart: this.readInputValue(event) });
  }

  /** 输入结束时间。 */
  protected onEndInput(event: Event): void {
    this.update({ dateEndExclusive: this.readInputValue(event) });
  }

  /** 输入目标引用。 */
  protected onRefsInput(event: Event): void {
    this.update({ targetRefs: this.readInputValue(event) });
  }

  /** 输入新贡献者名称。 */
  protected onContributorInput(event: Event): void {
    this.newContributor.set(this.readInputValue(event));
  }

  /** 选择贡献者。 */
  protected onContributorChange(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLSelectElement) {
      this.update({ contributorProfileId: target.value });
    }
  }

  /** 选择时间口径。 */
  protected onDateModeChange(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLSelectElement) {
      this.update({ dateMode: target.value === 'committer' ? 'committer' : 'author' });
    }
  }

  /** 选择仓库目录。 */
  protected async chooseDirectory(): Promise<void> {
    const selected = await this.api.projects.selectDirectory();
    if (selected !== null) {
      this.update({ repositoryPath: selected });
    }
  }

  /** 检测仓库类型。 */
  protected async detect(): Promise<void> {
    const repositoryPath = this.form().repositoryPath.trim();
    if (repositoryPath === '') {
      this.error.set(ZH_CN.errors.repositoryPathRequired);
      return;
    }
    try {
      this.detection.set(await this.api.git.detectRepository(repositoryPath));
      this.error.set(null);
    } catch (error) {
      this.error.set(`${ZH_CN.errors.loadFailed} ${this.errorMessage(error)}`);
    }
  }

  /** 新增贡献者档案。 */
  protected async addContributor(): Promise<void> {
    if (this.newContributor().trim() === '') {
      return;
    }
    const created = await this.api.git.addContributor(this.newContributor());
    this.contributors.set([...this.contributors(), created]);
    this.update({ contributorProfileId: created.id });
    this.newContributor.set('');
  }

  /** 执行分析。 */
  protected async analyze(): Promise<void> {
    const current = this.form();
    try {
      this.result.set(
        await this.api.git.analyze({
          contributorProfileId: current.contributorProfileId,
          dateEndExclusive: current.dateEndExclusive,
          dateMode: current.dateMode,
          dateStart: current.dateStart,
          refScope: {
            includeLocalBranches: current.includeLocalBranches,
            includeRemoteTracking: current.includeRemoteTracking,
            includeTags: current.includeTags,
          },
          repositoryId: 'selected-repository',
          repositoryPath: current.repositoryPath,
          targetRefs: current.targetRefs.split(',').map((item) => item.trim()).filter((item) => item.length > 0),
          timezone: 'Asia/Shanghai',
        }),
      );
      this.error.set(null);
    } catch {
      this.error.set(ZH_CN.errors.loadFailed);
    }
  }
}
