import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import {portfolioPlugin} from './web/portfolio/build'

export default defineConfig(({ mode }) => {
  const port = process.env.PORT || loadEnv(mode, process.cwd(), 'PORT').PORT || '3000'
  return {
    root: 'web',
    envDir: false,
    plugins: [react(),portfolioPlugin()],
    build: {
      outDir: '../dist/client', emptyOutDir: true,
      rollupOptions: { output: { manualChunks: { react: ['react','react-dom/client'] } } },
    },
    server: { host: '127.0.0.1', proxy: { '/api': { target: 'http://127.0.0.1:' + port, changeOrigin: false } } },
  }
})
