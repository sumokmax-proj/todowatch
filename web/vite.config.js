import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // shared/ 폴더를 @shared 로 import 가능
      '@shared': path.resolve(__dirname, '../shared'),
    },
  },
  server: {
    proxy: {
      // 개발 시 자막 CORS 우회
      '/api': 'http://localhost:3200',
    },
  },
})
