import { resolve } from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const isProd = mode === 'production';
  return {
    base: './',
    plugins: [react()],
    define: {
      IS_PROD: JSON.stringify(isProd),
      IS_DEV: JSON.stringify(!isProd),
      global: 'globalThis',
    },
    resolve: {
      alias: [
        { find: /^~(.+)/, replacement: '$1' },
        { find: '@defi_types', replacement: resolve(import.meta.dirname, '../typings') },
        { find: 'src', replacement: resolve(import.meta.dirname, './src') },
        { find: 'buffer', replacement: 'buffer/' },
        { find: 'stream', replacement: 'stream-browserify' },
        { find: 'process/browser', replacement: 'process/browser.js' },
        // Force a single moment instance so `moment/locale/*` UMD registrations
        // attach to the exact same `moment` imported by application code.
        {
          find: /^moment$/,
          replacement: resolve(
            import.meta.dirname,
            './node_modules/moment/moment.js'
          ),
        },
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
