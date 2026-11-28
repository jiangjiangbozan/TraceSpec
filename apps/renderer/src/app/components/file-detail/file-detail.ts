/**
 * 规范文件详情页。
 *
 * 需求：展示内容、父级作用域链与历史版本数量；纯文本内容展示，
 * 不执行文件中的 HTML/脚本。
 */

import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import type { AgentContentDto } from '@tracespec/contracts';
import { ZH_CN } from '../../i18n/zh-cn';
import { DesktopApi } from '../../services/desktop-api';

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

  private readonly api = inject(DesktopApi);
  private readonly route = inject(ActivatedRoute);

  constructor() {
    const fileId = this.route.snapshot.paramMap.get('fileId') ?? '';
    void this.load(fileId);
  }

  /** 加载内容、作用域链。 */
  protected async load(fileId: string): Promise<void> {
    try {
      const [content, scopes] = await Promise.all([
        this.api.agents.read({ id: fileId }),
        this.api.agents.scope({ id: fileId }),
      ]);
      this.content.set(content);
      this.parentScopes.set(scopes.map((scope) => scope.relPath));
      this.error.set(null);
    } catch {
      this.error.set(ZH_CN.errors.loadFailed);
    }
  }
}
