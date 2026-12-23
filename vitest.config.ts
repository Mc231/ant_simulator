import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // *.long.test.ts are whole-run simulations: they run without coverage, which would slow them down several times.
    testTimeout: 60_000,
    coverage: { provider: 'v8', include: ['src/sim/**/*.ts', 'src/game/**/*.ts'], exclude: ['**/*.test.ts', '**/*fixtures.ts'], thresholds: { perFile: true, lines: 90, branches: 90 } },
  },
});
