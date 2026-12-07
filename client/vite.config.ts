import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  // Cible du proxy /api modifiable via client/.env.local (API_PROXY_TARGET) si le port 4000 est occupé
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwindcss()],
    server: {
      // En local, les appels /api sont redirigés vers l'API Express
      proxy: { '/api': env.API_PROXY_TARGET || 'http://localhost:4000' },
    },
  }
})
