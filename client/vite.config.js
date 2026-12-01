import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  server: { port: 5320, proxy: { '/api': { target: 'http://localhost:4312', changeOrigin: false, xfwd: true } } },
  build: { sourcemap: false },
});
