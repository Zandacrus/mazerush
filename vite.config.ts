import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    // Phaser alone is about 1.5 MB (0.4 MB compressed), so the default 500 kB warning is noise.
    chunkSizeWarningLimit: 2000,
  },
});
