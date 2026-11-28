/**
 * 应用根组件。
 *
 * 需求：只承载路由出口，不写业务状态。
 */

import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/** 根组件。 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {}
