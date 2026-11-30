import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Beim Entwickeln (npm run dev) gehen API-Aufrufe ans lokale Backend
    proxy: {
      '/api': 'http://localhost:8000',
    },
  },
})
