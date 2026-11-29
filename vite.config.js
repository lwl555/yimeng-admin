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
  // 开发/预览只监听本机，避免同网段可直接访问
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
})
