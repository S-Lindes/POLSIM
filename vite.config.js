import { defineConfig } from 'vite';

// La web vive en la carpeta web/ y se compila en dist/ (lo que publica Cloudflare Pages).
export default defineConfig({
  root: 'web',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
  },
});
