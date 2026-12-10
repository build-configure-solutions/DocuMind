import { readFileSync } from 'fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Versione mostrata in Impostazioni: VITE_APP_VERSION (vendor-tool / APP_VERSION nel .env)
// se impostata, altrimenti la `version` di package.json (allineata al tag a ogni rilascio).
const pkgVersion = (() => {
  try { return JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version; } catch { return null; }
})();
const envVersion = (process.env.VITE_APP_VERSION || '').trim();
const appVersion = envVersion && envVersion !== 'dev' ? envVersion : (pkgVersion || 'dev');

export default defineConfig({
  plugins: [react()],
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion),
  },
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        // Ollama cold-start and slow processing can take up to 15 minutes
        proxyTimeout: 900000,  // 15 min
        timeout: 900000,
      },
      '/socket.io': {
        target: 'http://localhost:3001',
        ws: true,
      },
    },
  },
});
