import { defineConfig } from 'vitest/config';

// GitHub Pages serves the site at /<repo>/
export default defineConfig({
  base: '/zillion/',
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
