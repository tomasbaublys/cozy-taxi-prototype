import { defineConfig } from 'vite';

// GitHub Pages serves the project under /cozy-taxi-prototype/; dev stays at /, preview matches the build.
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/cozy-taxi-prototype/' : '/',
  server: { host: true, port: 5173 },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
}));
