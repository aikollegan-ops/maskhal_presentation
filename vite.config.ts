/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { fallbackImagePlugin } from './scripts/fallbackPlugin';

// GitHub Pages serves the site from /<repository name>/.
export default defineConfig({
  base: '/maskhal_presentation/',
  plugins: [fallbackImagePlugin()],
  build: { target: 'es2022', sourcemap: true },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
