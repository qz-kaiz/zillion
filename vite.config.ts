import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

// GitHub Pages serves the site at /<repo>/
export default defineConfig({
  base: '/zillion/',
  build: {
    rolldownOptions: {
      // The game, plus the owner's dashboard at /zillion/admin.html
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        admin: resolve(import.meta.dirname, 'admin.html'),
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
