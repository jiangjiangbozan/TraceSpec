/**
 * 文件监听适配器。
 *
 * 需求：事件只触发复核，不直接作为文件状态；防抖合并编辑器原子写；
 * 监听失败向外抛出，不静默吞掉。
 */

import chokidar from 'chokidar';
import type { WatchPort } from '@tracespec/application';

/** 事件防抖窗口（毫秒）。 */
const DEBOUNCE_MS = 250;

/** chokidar 监听适配器。 */
export class ChokidarWatchPort implements WatchPort {
  private stop: (() => void) | null = null;

  async watch(roots: readonly string[], onChange: (path: string) => void): Promise<() => Promise<void>> {
    if (roots.length === 0) {
      return async () => undefined;
    }
    const timers = new Map<string, NodeJS.Timeout>();
    const watcher = chokidar.watch([...roots], {
      ignoreInitial: true,
      depth: 20,
      ignored: /(^|[/\\])(node_modules|\.git|dist|out)([/\\]|$)/,
    });
    watcher.on('all', (_event, changedPath) => {
      const previous = timers.get(changedPath);
      if (previous !== undefined) {
        clearTimeout(previous);
      }
      timers.set(changedPath, setTimeout(() => onChange(changedPath), DEBOUNCE_MS));
    });
    const stop = async (): Promise<void> => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
      await watcher.close();
    };
    this.stop = () => {
      void stop();
    };
    return stop;
  }

  /** 释放当前监听。 */
  dispose(): void {
    this.stop?.();
    this.stop = null;
  }
}
