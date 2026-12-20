import { defineConfig } from 'vite';

// La web vive en la carpeta web/ y se compila en dist/ (lo que publica Cloudflare Pages).
export default defineConfig({
  root: 'web',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    // El modelo 3D del Congreso (con Three.js) pesa unos 590 kB, pero va aparte
    // y solo se descarga al entrar en esa sección.
    chunkSizeWarningLimit: 700,
  },
  server: {
    port: 5173,
  },
});
