import { defineConfig } from 'vitest/config';
import { offlineBuild } from './scripts/offline-build';

export default defineConfig(({ mode }) => {
  // AP2C stays a preparation branch until the AP2A engine and income meter are accepted.
  if (mode === 'ap2-test')
    throw new Error('AP2 playtest activation is waiting for AP2A acceptance.');
  return {
    base: '/mini-market-game/',
    plugins: [offlineBuild()],
    build: {
      rollupOptions: { output: { manualChunks: { three: ['three'] } } },
      chunkSizeWarningLimit: 1600,
    },
    // Keep license headers such as three.js's MIT notice in the minified bundle.
    esbuild: { legalComments: 'inline' },
    test: { include: ['tests/**/*.test.ts'], environment: 'node' },
  };
});
