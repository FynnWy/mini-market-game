import { defineConfig } from 'vitest/config';
import { offlineBuild } from './scripts/offline-build';

export default defineConfig({
  base: '/mini-market-game/',
  plugins: [offlineBuild()],
  build: {
    rollupOptions: { output: { manualChunks: { three: ['three'] } } },
    chunkSizeWarningLimit: 1600,
  },
  // Keep license headers such as three.js's MIT notice in the minified bundle.
  esbuild: { legalComments: 'inline' },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
