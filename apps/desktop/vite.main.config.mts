import { defineConfig } from 'vite';

// 原生模块不能打进 JS bundle：better-sqlite3 / chokidar 的 .node
// 必须作为外部依赖由 Forge 复制并在 asar 外解包。
export default defineConfig({
  build: {
    rollupOptions: {
      external: ['better-sqlite3', 'chokidar'],
    },
  },
});
