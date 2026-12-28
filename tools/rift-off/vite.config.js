import { defineConfig } from 'vite';

export default defineConfig({
  base: '/war-game/',
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 4096 },
});
