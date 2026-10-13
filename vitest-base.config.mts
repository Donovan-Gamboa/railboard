import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The first test of a spec file pays for the first draw: over the usual 5 seconds on a busy laptop.
    testTimeout: 15_000,
  },
});
