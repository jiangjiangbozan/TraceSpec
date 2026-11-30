/**
 * 应用根组件。
 *
 * 需求：承载路由出口与全局返回操作；不写业务状态。
 */

import { Location } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { ZH_CN } from './i18n/zh-cn';

/** 根组件。 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly text = ZH_CN;
  protected readonly canGoBack = signal(false);

  private readonly location = inject(Location);
  private readonly router = inject(Router);

  constructor() {
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => this.canGoBack.set(event.urlAfterRedirects !== '/'));
  }

  /** 返回上一页；顶层页面无历史时按钮禁用。 */
  protected onBack(): void {
    if (this.canGoBack()) {
      this.location.back();
    }
  }
}
