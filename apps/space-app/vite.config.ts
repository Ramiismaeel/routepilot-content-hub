import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// In development the SPA proxies /api to the local Fastify server, so the
// browser sees one origin exactly like in production (see docs/architecture.md, section 5).
export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
})
