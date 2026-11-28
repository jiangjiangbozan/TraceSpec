/**
 * 文件变更事件列表。
 *
 * 需求：展示新增、修改、删除事件及其时间；事件由父组件传入，
 * 本组件只负责展示，不请求数据。
 */

import { Component, input } from '@angular/core';
import type { AgentFileEventDto } from '@tracespec/contracts';
import { ZH_CN } from '../../i18n/zh-cn';

/** 事件列表组件。 */
@Component({
  selector: 'app-event-list',
  imports: [],
  templateUrl: './event-list.html',
  styleUrl: './event-list.scss',
})
export class EventList {
  /** 事件输入。 */
  readonly events = input<readonly AgentFileEventDto[]>([]);
  protected readonly text = ZH_CN;
}
