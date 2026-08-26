import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Project site under bruce12-glitch.github.io/shaderflow/
  base: '/shaderflow/',
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
  },
  build: {
    // The >500 kB remainder is the async three.js vendor chunk behind
    // <Suspense> — intentionally large, never blocks first paint.
    chunkSizeWarningLimit: 1100,
  },
});
