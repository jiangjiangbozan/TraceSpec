/**
 * 报告列表与预览页。
 *
 * 需求：从分析运行生成报告；查看主题、证据与 Markdown 正文；
 * 导出 JSON/Markdown 由浏览器下载，不经过被禁用的交互式验证。
 */

import { Component, inject, signal } from '@angular/core';
import type { ReportDetailDto, ReportDto } from '@tracespec/contracts';
import { ZH_CN } from '../../i18n/zh-cn';
import { DesktopApi } from '../../services/desktop-api';

/** 报告列表组件。 */
@Component({
  selector: 'app-report-list',
  imports: [],
  templateUrl: './report-list.html',
  styleUrl: './report-list.scss',
})
export class ReportList {
  protected readonly text = ZH_CN.report;
  protected readonly reports = signal<readonly ReportDto[]>([]);
  protected readonly detail = signal<ReportDetailDto | null>(null);
  protected readonly runId = signal('');
  protected readonly title = signal('');
  protected readonly error = signal<string | null>(null);

  private readonly api = inject(DesktopApi);

  constructor() {
    void this.load();
  }

  /** 加载报告列表。 */
  protected async load(): Promise<void> {
    try {
      this.reports.set(await this.api.reports.list());
      this.error.set(null);
    } catch {
      this.error.set(ZH_CN.errors.loadFailed);
    }
  }

  /** 从输入事件读取文本值。 */
  private readInputValue(event: Event): string {
    const target = event.target;
    return target instanceof HTMLInputElement ? target.value : '';
  }

  /** 输入运行 ID。 */
  protected onRunIdInput(event: Event): void {
    this.runId.set(this.readInputValue(event));
  }

  /** 输入报告标题。 */
  protected onTitleInput(event: Event): void {
    this.title.set(this.readInputValue(event));
  }

  /** 生成报告。 */
  protected async generate(): Promise<void> {
    if (this.runId().trim() === '' || this.title().trim() === '') {
      return;
    }
    try {
      await this.api.reports.generate({ analysisRunId: this.runId(), title: this.title() });
      await this.load();
      this.error.set(null);
    } catch {
      this.error.set(ZH_CN.errors.loadFailed);
    }
  }

  /** 打开报告明细。 */
  protected async open(report: ReportDto): Promise<void> {
    try {
      this.detail.set(await this.api.reports.detail({ id: report.id }));
      this.error.set(null);
    } catch {
      this.error.set(ZH_CN.errors.loadFailed);
    }
  }

  /** 导出 Markdown。 */
  protected exportMarkdown(): void {
    const current = this.detail();
    if (current === null) {
      return;
    }
    this.download(`${current.report.title}.md`, current.report.bodyMd, 'text/markdown');
  }

  /** 导出 JSON（含证据）。 */
  protected exportJson(): void {
    const current = this.detail();
    if (current === null) {
      return;
    }
    this.download(`${current.report.title}.json`, JSON.stringify(current, null, 2), 'application/json');
  }

  /** 触发浏览器下载。 */
  private download(fileName: string, content: string, mimeType: string): void {
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    URL.revokeObjectURL(url);
  }
}
