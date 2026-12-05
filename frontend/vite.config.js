import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const GATEWAY_TARGET = process.env.VITE_GATEWAY_URL || 'http://127.0.0.1:8000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: GATEWAY_TARGET,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
      '/user-api': {
        target: GATEWAY_TARGET,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/user-api/, ''),
      },
      '/menu-api': {
        target: GATEWAY_TARGET,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/menu-api/, ''),
      },
      '/order-api': {
        target: GATEWAY_TARGET,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/order-api/, ''),
      },
      '/payment-api': {
        target: GATEWAY_TARGET,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/payment-api/, ''),
      },
      '/notification-api': {
        target: GATEWAY_TARGET,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/notification-api/, ''),
      },
      '/delivery-api': {
        target: GATEWAY_TARGET,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/delivery-api/, ''),
      },
    },
  },
})
