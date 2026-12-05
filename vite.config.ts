import { defineConfig } from 'vitest/config';
import { offlineBuild } from './scripts/offline-build';

export default defineConfig({
  base: '/mini-market-game/',
  plugins: [offlineBuild()],
  build: {
    rollupOptions: { output: { manualChunks: { three: ['three'] } } },
    chunkSizeWarningLimit: 1600,
  },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
