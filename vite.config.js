import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = env.API_PROXY_TARGET || 'http://localhost:4000'

  return {
    plugins: [react()],
    // "@/components/ui/..." resolves to src/, the shadcn-style import path.
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      // The browser calls /api/* on its own origin; Vite forwards to the API, so no CORS is needed.
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
    test: {
      // Tests mock fetch by the /api/... paths, so they run with the proxy base.
      env: { VITE_API_URL: '/api' },
      environment: 'jsdom',
      setupFiles: './src/test/setup.js',
    },
  }
})
