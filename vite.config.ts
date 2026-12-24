import { defineConfig } from 'vite';
// Tests with real keys start a second server, which keeps its own prepared packages, so that neither disturbs the other. It does not watch the files:
// one that is saved meanwhile would load the page anew in the middle of a test.
export default defineConfig({ cacheDir: process.env.VITE_CACHE, build: { target: 'esnext', chunkSizeWarningLimit: 2000 }, server: { port: 5199, strictPort: true, ...(process.env.VITE_CACHE ? { watch: null } : {}) } });
