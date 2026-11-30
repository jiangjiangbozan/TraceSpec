/**
 * Electron 主进程：应用生命周期、窗口安全配置、Core 装配与 IPC 注册。
 *
 * 需求：Renderer 无 Node 能力；启动复核项目路径；不在此写业务逻辑。
 */

import { app, BrowserWindow, dialog, session } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import started from 'electron-squirrel-startup';
import { createCore, resolveDataLocation } from '@tracespec/adapters-node';
import type { Core } from '@tracespec/adapters-node';
import { formatBusinessTime } from '@tracespec/adapters-node';
import { registerIpc } from './ipc';

if (started) {
  app.quit();
}

/** 当前 Core 实例，退出时释放资源。 */
let core: Core | null = null;

/** 解析 Angular 构建产物路径。 */
function resolveRendererPath(): string {
  const relative = path.join('..', '..', 'renderer', 'dist', 'renderer', 'browser', 'index.html');
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'browser', 'index.html');
  }
  return path.resolve(__dirname, relative);
}

/** 设置严格 CSP，阻止不可信脚本与外链。 */
async function applyContentSecurityPolicy(): Promise<void> {
  await session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': ["default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'"],
      },
    });
  });
}

/** 创建主窗口。 */
function createWindow(): void {
  const window = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true,
    },
  });
  window.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedUrl) => {
    writeDiagnostic(`RENDERER_LOAD_FAILED ${errorCode} ${errorDescription}`);
    // file:// 下 Ctrl+R 会把 hash 路由整条当文件路径加载，导致 ERR_FILE_NOT_FOUND。
    // 用 loadFile 重新加载真实文件，并保留 hash 让 Angular 恢复到原路由。
    if (errorCode === -6 && validatedUrl.startsWith('file://')) {
      const hashIndex = validatedUrl.indexOf('#');
      const hash = hashIndex >= 0 ? validatedUrl.slice(hashIndex + 1) : '';
      void window.loadFile(resolveRendererPath(), { hash });
    }
  });
  window.webContents.on('console-message', (_event, level, message) => {
    if (level >= 2) {
      writeDiagnostic(`RENDERER_CONSOLE[${level}] ${message}`);
    }
  });
  window.webContents.on('did-finish-load', () => {
    void window.webContents
      .executeJavaScript(
        'JSON.stringify({length: document.querySelector("app-root")?.innerHTML.length ?? -1, ' +
          'sheets: document.styleSheets.length, ' +
          'bg: getComputedStyle(document.body).backgroundColor, ' +
          'font: getComputedStyle(document.body).fontFamily})',
      )
      .then((snapshot: unknown) => writeDiagnostic(`DOM_SNAPSHOT ${String(snapshot)}`))
      .catch((error: unknown) => writeDiagnostic(`DOM_CHECK_FAILED ${String(error)}`));
  });
  window.loadFile(resolveRendererPath());
}

/** 追加渲染进程诊断日志。 */
function writeDiagnostic(message: string): void {
  const logPath = path.join(app.getPath('userData'), 'renderer.log');
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  fs.appendFileSync(logPath, `${new Date().toISOString()} ${message}\n`, 'utf8');
}

/** 应用启动：装配 Core、复核路径、注册 IPC。 */
async function startApplication(): Promise<void> {
  const location = resolveDataLocation({});
  core = createCore(location, formatBusinessTime(new Date()));
  await core.projects.reconcile();
  await core.startWatching();
  registerIpc(core);
  await applyContentSecurityPolicy();
  createWindow();
}

/** 启动失败时展示错误框并退出，避免无窗口无提示。 */
function reportStartupFailure(error: unknown): void {
  const detail = error instanceof Error ? error.stack ?? error.message : String(error);
  const logPath = path.join(app.getPath('userData'), 'startup-error.log');
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  fs.writeFileSync(logPath, `${new Date().toISOString()}\n${detail}\n`, 'utf8');
  dialog.showErrorBox('TraceSpec 启动失败', detail);
  app.quit();
}

app.whenReady().then(() => {
  startApplication().catch(reportStartupFailure);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

app.on('before-quit', (event) => {
  if (core === null) {
    return;
  }
  event.preventDefault();
  const current = core;
  core = null;
  current.dispose().then(() => app.quit()).catch((error: unknown) => {
    throw error;
  });
});
