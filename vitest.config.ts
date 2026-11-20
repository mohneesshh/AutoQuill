import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
  resolve: {
    alias: [
      // pdf.js's modern build needs JS APIs newer than Node has (e.g. Uint8Array#toHex)
      { find: /^pdfjs-dist$/, replacement: resolve(__dirname, 'node_modules/pdfjs-dist/legacy/build/pdf.mjs') },
      { find: '@engine', replacement: resolve(__dirname, 'src/engine') },
      { find: '@storage', replacement: resolve(__dirname, 'src/storage') },
      { find: '@types', replacement: resolve(__dirname, 'src/types') },
    ],
  },
});
