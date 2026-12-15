import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': process.env.AGENT_RELAY_API_URL ?? 'http://127.0.0.1:3011',
    },
  },
  preview: {
    port: 4173,
    proxy: {
      '/api': process.env.AGENT_RELAY_API_URL ?? 'http://127.0.0.1:3011',
    },
  },
});
