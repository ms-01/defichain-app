import { resolve } from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { nodePolyfills } from 'vite-plugin-node-polyfills';

export default defineConfig(({ mode }) => {
  const isProd = mode === 'production';
  return {
    base: './',
    plugins: [
      react(),
      nodePolyfills({
        include: ['buffer', 'process', 'stream', 'util', 'events'],
        globals: {
          Buffer: true,
          global: true,
          process: true,
        },
      }),
    ],
    define: {
      IS_PROD: JSON.stringify(isProd),
      IS_DEV: JSON.stringify(!isProd),
    },
    resolve: {
      alias: [
        { find: /^~(.+)/, replacement: '$1' },
        { find: '@defi_types', replacement: resolve(import.meta.dirname, '../typings') },
        { find: 'src', replacement: resolve(import.meta.dirname, './src') },
      ],
    },
    css: {
      preprocessorOptions: {
        scss: {
          silenceDeprecations: ['legacy-js-api', 'import', 'global-builtin', 'color-functions', 'slash-div', 'if-function'],
        },
      },
    },
    server: {
      port: 5001,
    },
    build: {
      outDir: 'build/release',
      emptyOutDir: true,
      target: 'es2020',
      sourcemap: false,
      chunkSizeWarningLimit: 3000,
      rollupOptions: {
        onwarn(warning, warn) {
          if (warning.code === 'EVAL' || warning.code === 'CIRCULAR_DEPENDENCY') return;
          warn(warning);
        },
      },
    },
  };
});
