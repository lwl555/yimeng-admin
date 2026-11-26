import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base 用相对路径，兼容 GitHub Pages 子路径与 Cloudflare Pages 根路径
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 1500,
  },
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
    port: 5173,
  },
  preview: {
    host: '0.0.0.0',
    allowedHosts: true,
    port: 4173,
  },
})
