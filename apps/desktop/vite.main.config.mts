import { defineConfig } from 'vite';

// 只有 better-sqlite3 含原生 .node，必须 external 并由 Forge 解包。
// chokidar 是纯 JS，随主进程 bundle 打包，避免其依赖 readdirp 在 asar 中缺失。
export default defineConfig({
  build: {
    rollupOptions: {
      external: ['better-sqlite3'],
    },
  },
});
