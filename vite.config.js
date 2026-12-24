import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // działa też pod adresem /partyfox/
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: { chunkSizeWarningLimit: 900 }
});
