/**
 * 规范文件列表页。
 *
 * 需求：扫描项目、查看文件清单、勾选两份文件比较、进入详情与事件页。
 */

import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import type { AgentFileDto, AgentFileEventDto } from '@tracespec/contracts';
import { ZH_CN } from '../../i18n/zh-cn';
import { DesktopApi } from '../../services/desktop-api';
import { EventList } from '../event-list/event-list';

/** 文件列表组件。 */
@Component({
  selector: 'app-file-list',
  imports: [EventList],
  templateUrl: './file-list.html',
  styleUrl: './file-list.scss',
})
export class FileList {
  protected readonly text = ZH_CN;
  protected readonly files = signal<readonly AgentFileDto[]>([]);
  protected readonly events = signal<readonly AgentFileEventDto[]>([]);
  protected readonly selected = signal<readonly string[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly projectId = signal('');

  private readonly api = inject(DesktopApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  constructor() {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.projectId.set(id);
    void this.load();
  }

  /** 加载文件与事件。 */
  protected async load(): Promise<void> {
    const request = { id: this.projectId() };
    try {
      const [files, events] = await Promise.all([
        this.api.agents.list(request),
        this.api.agents.events(request),
      ]);
      this.files.set(files);
      this.events.set(events);
      this.error.set(null);
    } catch {
      this.error.set(ZH_CN.errors.loadFailed);
    }
  }

  /** 重新扫描并刷新。 */
  protected async scan(): Promise<void> {
    await this.api.agents.scan({ id: this.projectId() });
    await this.load();
  }

  /** 切换比较选择，最多两份。 */
  protected toggleCompare(fileId: string): void {
    const current = this.selected();
    if (current.includes(fileId)) {
      this.selected.set(current.filter((item) => item !== fileId));
      return;
    }
    if (current.length >= 2) {
      this.selected.set([current[1] ?? fileId, fileId]);
      return;
    }
    this.selected.set([...current, fileId]);
  }

  /** 打开比较视图。 */
  protected compare(): void {
    const [leftId, rightId] = this.selected();
    if (leftId === undefined || rightId === undefined) {
      return;
    }
    void this.router.navigate(['/projects', this.projectId(), 'compare', leftId, rightId]);
  }

  /** 打开文件详情。 */
  protected openDetail(file: AgentFileDto): void {
    void this.router.navigate(['/projects', this.projectId(), 'files', file.id]);
  }
}
