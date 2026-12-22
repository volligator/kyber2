import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths, so the build also works from a subfolder on a web server.
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
