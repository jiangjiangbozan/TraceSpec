/**
 * 系统能力适配器：时钟与标识生成。
 *
 * 需求：时间显式指定 Asia/Shanghai，不依赖运行环境默认时区；
 * 标识使用 UUID，保证跨会话稳定。
 */

import { randomUUID } from 'node:crypto';
import type { ClockPort, IdGeneratorPort } from '@tracespec/application';

/** 业务时区，所有时间字符串均带 +08:00 偏移。 */
export const BUSINESS_TIME_ZONE = 'Asia/Shanghai';

/** 按业务时区格式化时间。 */
export function formatBusinessTime(value: Date): string {
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(value);
  const pick = (type: string): string => parts.find((part) => part.type === type)?.value ?? '';
  return `${pick('year')}-${pick('month')}-${pick('day')}T${pick('hour')}:${pick('minute')}:${pick('second')}+08:00`;
}

/** 系统时钟适配器。 */
export class SystemClock implements ClockPort {
  now(): string {
    return formatBusinessTime(new Date());
  }
}

/** UUID 标识生成器。 */
export class UuidGenerator implements IdGeneratorPort {
  next(): string {
    return randomUUID();
  }
}
