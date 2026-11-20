import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { crx } from '@crxjs/vite-plugin';
import { resolve } from 'path';
import manifest from './manifest.json';

export default defineConfig({
  plugins: [
    react(),
    crx({ manifest }),
  ],
  resolve: {
    alias: {
      '@engine': resolve(__dirname, 'src/engine'),
      '@storage': resolve(__dirname, 'src/storage'),
      '@types': resolve(__dirname, 'src/types'),
      '@content': resolve(__dirname, 'src/content'),
      '@popup': resolve(__dirname, 'src/popup'),
      '@options': resolve(__dirname, 'src/options'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // offscreen page isn't referenced by the manifest, so list it explicitly
    rollupOptions: {
      input: { offscreen: resolve(__dirname, 'src/offscreen/index.html') },
    },
  },
});
