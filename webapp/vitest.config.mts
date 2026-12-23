import { resolve } from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@defi_types': resolve(import.meta.dirname, '../typings'),
      src: resolve(import.meta.dirname, './src'),
    },
  },
  test: {
    environment: 'happy-dom',
    globals: true,
    setupFiles: [
      './test/mockLocalStorage.js',
      './test/setupTests.ts',
      './test/setupRpcInitialData.ts',
    ],
    include: ['src/**/__tests__/**/*.test.{ts,tsx}', 'src/**/__test__/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}', 'src/**/*.spec.{ts,tsx}'],
    exclude: ['node_modules/**'],
    css: false,
    pool: 'forks',
    restoreMocks: false,
  },
});
