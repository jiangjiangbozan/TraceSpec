/**
 * 原文对照视图。
 *
 * 需求：并排展示新增、删除、相等行；行级差异由领域算法计算，
 * 本组件只渲染结果。
 */

import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import type { DiffLineDto } from '@tracespec/contracts';
import { ZH_CN } from '../../i18n/zh-cn';
import { DesktopApi } from '../../services/desktop-api';

/** 差异视图组件。 */
@Component({
  selector: 'app-diff-view',
  imports: [],
  templateUrl: './diff-view.html',
  styleUrl: './diff-view.scss',
})
export class DiffView {
  protected readonly text = ZH_CN;
  protected readonly lines = signal<readonly DiffLineDto[]>([]);
  protected readonly error = signal<string | null>(null);

  private readonly api = inject(DesktopApi);
  private readonly route = inject(ActivatedRoute);

  constructor() {
    void this.load();
  }

  /** 加载比较结果。 */
  protected async load(): Promise<void> {
    const params = this.route.snapshot.paramMap;
    try {
      this.lines.set(
        await this.api.agents.compare({
          leftId: params.get('leftId') ?? '',
          rightId: params.get('rightId') ?? '',
        }),
      );
      this.error.set(null);
    } catch {
      this.error.set(ZH_CN.errors.loadFailed);
    }
  }
}
