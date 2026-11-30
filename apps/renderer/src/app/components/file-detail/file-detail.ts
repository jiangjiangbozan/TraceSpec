/**
 * 规范文件详情页。
 *
 * 需求：以结构化方式渲染 Markdown（不执行文件内容），支持编辑后写回真实文件；
 * 展示父级作用域链与历史版本数量。
 */

import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import type { AgentContentDto } from '@tracespec/contracts';
import { ZH_CN } from '../../i18n/zh-cn';
import { DesktopApi } from '../../services/desktop-api';
import { parseMarkdown } from '../../utils/markdown';

/** 文件详情组件。 */
@Component({
  selector: 'app-file-detail',
  imports: [],
  templateUrl: './file-detail.html',
  styleUrl: './file-detail.scss',
})
export class FileDetail {
  protected readonly text = ZH_CN;
  protected readonly content = signal<AgentContentDto | null>(null);
  protected readonly parentScopes = signal<readonly string[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly editing = signal(false);
  protected readonly draft = signal('');
  protected readonly blocks = computed(() => parseMarkdown(this.content()?.content ?? ''));

  private readonly api = inject(DesktopApi);
  private readonly route = inject(ActivatedRoute);
  private readonly fileId = this.route.snapshot.paramMap.get('fileId') ?? '';

  constructor() {
    void this.load();
  }

  /** 加载内容、作用域链。 */
  protected async load(): Promise<void> {
    try {
      const [content, scopes] = await Promise.all([
        this.api.agents.read({ id: this.fileId }),
        this.api.agents.scope({ id: this.fileId }),
      ]);
      this.content.set(content);
      this.draft.set(content.content);
      this.parentScopes.set(scopes.map((scope) => scope.relPath));
      this.error.set(null);
    } catch {
      this.error.set(ZH_CN.errors.loadFailed);
    }
  }

  /** 进入编辑态。 */
  protected onEdit(): void {
    this.draft.set(this.content()?.content ?? '');
    this.editing.set(true);
  }

  /** 取消编辑。 */
  protected onCancel(): void {
    this.editing.set(false);
  }

  /** 输入事件更新草稿。 */
  protected onDraftInput(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLTextAreaElement) {
      this.draft.set(target.value);
    }
  }

  /** 保存编辑并重新加载。 */
  protected async onSave(): Promise<void> {
    try {
      await this.api.agents.write({ content: this.draft(), id: this.fileId });
      this.editing.set(false);
      await this.load();
      this.error.set(null);
    } catch {
      this.error.set(ZH_CN.errors.saveFailed);
    }
  }
}
