import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ command, mode, isPreview }) => {
  const env = loadEnv(mode, process.cwd(), 'STRAPI_')
  const target = env.STRAPI_PROXY_TARGET || 'http://localhost:1337'
  const token = env.STRAPI_JETON

  if (command === 'serve' && !isPreview && !token) {
    throw new Error('STRAPI_JETON doit être défini pour démarrer Vite')
  }

  return {
    plugins: [react()],
    server: {
      proxy: {
        '^/api/events(?:/[^/?]+)?(?:\\?|$)': {
          target,
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyRequest, request) => {
              if (request.method === 'GET' && token) {
                proxyRequest.setHeader('Authorization', `Bearer ${token}`)
              }
            })
          },
        },
        '/api': target,
        '/uploads': target,
      },
    },
  }
})
