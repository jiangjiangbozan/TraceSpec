/**
 * 项目列表页。
 *
 * 需求：登记项目、移除登记、重新定位失效路径；
 * 组件只管展示与事件，请求走 DesktopApi 服务。
 */

import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { ProjectDto } from '@tracespec/contracts';
import { ZH_CN } from '../../i18n/zh-cn';
import { DesktopApi } from '../../services/desktop-api';

/** 项目列表组件。 */
@Component({
  selector: 'app-project-list',
  imports: [],
  templateUrl: './project-list.html',
  styleUrl: './project-list.scss',
})
export class ProjectList {
  protected readonly text = ZH_CN;
  protected readonly projects = signal<readonly ProjectDto[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly adding = signal(false);
  protected readonly newName = signal('');
  protected readonly newPath = signal('');

  private readonly api = inject(DesktopApi);
  private readonly router = inject(Router);

  constructor() {
    void this.load();
  }

  /** 加载项目列表。 */
  protected async load(): Promise<void> {
    try {
      this.projects.set(await this.api.projects.list());
      this.error.set(null);
    } catch {
      this.error.set(ZH_CN.errors.loadFailed);
    }
  }

  /** 打开目录选择器并预填路径。 */
  protected async chooseDirectory(): Promise<void> {
    const selected = await this.api.projects.selectDirectory();
    if (selected !== null) {
      this.newPath.set(selected);
    }
  }

  /** 提交新项目登记。 */
  protected async add(): Promise<void> {
    if (this.newName().trim() === '' || this.newPath().trim() === '') {
      return;
    }
    await this.api.projects.add({
      name: this.newName(),
      note: '',
      rootPath: this.newPath(),
      tags: [],
    });
    this.adding.set(false);
    this.newName.set('');
    this.newPath.set('');
    await this.load();
  }

  /** 移除项目登记（不删除磁盘数据）。 */
  protected async remove(project: ProjectDto): Promise<void> {
    await this.api.projects.remove({ id: project.id });
    await this.load();
  }

  /** 重新定位失效项目。 */
  protected async relocate(project: ProjectDto): Promise<void> {
    const selected = await this.api.projects.selectDirectory();
    if (selected === null) {
      return;
    }
    await this.api.projects.relocate({ id: project.id, rootPath: selected });
    await this.load();
  }

  /** 进入项目的规范文件列表。 */
  protected openFiles(project: ProjectDto): void {
    void this.router.navigate(['/projects', project.id, 'files']);
  }

  /** 从输入事件读取文本值。 */
  private readInputValue(event: Event): string {
    const target = event.target;
    return target instanceof HTMLInputElement ? target.value : '';
  }

  /** 输入项目名称。 */
  protected onNameInput(event: Event): void {
    this.newName.set(this.readInputValue(event));
  }

  /** 输入项目路径。 */
  protected onPathInput(event: Event): void {
    this.newPath.set(this.readInputValue(event));
  }

  /** 进入 Git 分析页。 */
  protected openGit(): void {
    void this.router.navigate(['/git']);
  }

  /** 进入报告中心。 */
  protected openReports(): void {
    void this.router.navigate(['/reports']);
  }

  /** 状态文案。 */
  protected statusText(project: ProjectDto): string {
    const statuses = {
      active: ZH_CN.states.projectActive,
      deleted: ZH_CN.states.deleted,
      path_missing: ZH_CN.states.pathMissing,
    } as const;
    return statuses[project.status];
  }
}
