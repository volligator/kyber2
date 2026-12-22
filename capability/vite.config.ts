import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  build: { target: 'es2022', outDir: '../dist-capability', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
});
