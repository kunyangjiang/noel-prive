import { defineConfig } from 'vite';

export default defineConfig({
  server: { watch: { ignored: ['**/research/**'] } },
  build: {
    target: 'es2019',
    assetsInlineLimit: 0,
    rollupOptions: { input: { main: 'index.html', diag: 'diag.html' } },
  },
});
