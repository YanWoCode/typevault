import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    port: 5173,
    strictPort: true,  // 强制使用 5173，被占用时报错
  },
  build: {
    rollupOptions: {
      input: {
        main: './index.html',
        popup: './popup.html',
      },
    },
  },
})