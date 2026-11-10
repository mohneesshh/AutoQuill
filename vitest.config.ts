import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
  resolve: {
    alias: {
      '@engine': resolve(__dirname, 'src/engine'),
      '@storage': resolve(__dirname, 'src/storage'),
      '@types': resolve(__dirname, 'src/types'),
    },
  },
});
