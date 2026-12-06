import { rmSync } from 'node:fs';
import path from 'node:path';

import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    babel({ presets: [reactCompilerPreset({ compilationMode: 'annotation' })] }),
    tailwindcss(),
    {
      name: 'bootstrap-preload',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler(_html, ctx) {
          const assets = Object.values(ctx.bundle ?? {});
          const fonts = assets
            .filter((e) =>
              /vazirmatn-(arabic|latin)-wght-normal|inter-latin-wght-normal/.test(e.fileName),
            )
            .map((e) => ({
              tag: 'link',
              attrs: {
                rel: 'preload',
                as: 'font',
                type: 'font/woff2',
                crossorigin: 'anonymous',
                href: '/' + e.fileName,
              },
              injectTo: 'head' as const,
            }));
          const modules = assets
            .filter(
              (entry) => entry.type === 'chunk' && ['Application', 'env'].includes(entry.name),
            )
            .map((entry) => ({
              tag: 'link',
              attrs: { rel: 'modulepreload', href: '/' + entry.fileName },
              injectTo: 'head' as const,
            }));
          return [...fonts, ...modules];
        },
      },
    },
    {
      name: 'development-only-worker',
      apply: 'build',
      writeBundle(options) {
        if (options.dir) rmSync(path.join(options.dir, 'mockServiceWorker.js'), { force: true });
      },
    },
  ],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  server: { port: 5173, strictPort: true }, // 5173 is the origin the backend allows (CORS, Reverb, AUTH_FRONTEND_URL)
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
