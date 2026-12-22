import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const api = { '/api': process.env.API_URL ?? 'http://127.0.0.1:8000' }

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true, proxy: api },
  preview: { port: 4173, strictPort: true, proxy: api },
})
