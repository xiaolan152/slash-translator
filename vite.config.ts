import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { existsSync, renameSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';

export default defineConfig({
  root: resolve(__dirname, 'src/ui'),
  plugins: [
    react(),
    viteSingleFile(),
    {
      name: 'emit-app-html',
      closeBundle() {
        const distDir = resolve(__dirname, 'dist');
        const indexHtml = resolve(distDir, 'index.html');
        const appHtml = resolve(distDir, 'app.html');
        if (existsSync(indexHtml)) {
          if (existsSync(appHtml)) {
            unlinkSync(appHtml);
          }
          renameSync(indexHtml, appHtml);
        }
      },
    },
  ],
  build: {
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: false,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    rollupOptions: {
      input: resolve(__dirname, 'src/ui/index.html'),
      output: {
        entryFileNames: 'app.js',
        assetFileNames: '[name][extname]',
      },
    },
  },
});
