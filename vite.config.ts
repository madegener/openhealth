import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import {portfolioPlugin} from './web/portfolio/build'

export default defineConfig(({ mode }) => {
  const demo = mode === 'public-demo'
  const port = !demo && (process.env.PORT || loadEnv(mode, process.cwd(), 'PORT').PORT || '3000')
  return {
    root: 'web',
    envDir: false,
    appType: demo ? 'mpa' : 'spa',
    plugins: [react(), !demo && portfolioPlugin()],
    build: {
      outDir: demo ? '../dist/public-demo' : '../dist/client', emptyOutDir: true,
      rollupOptions: { output: { manualChunks: { react: ['react','react-dom/client'] } } },
    },
    server: { host: '127.0.0.1', proxy: demo ? undefined : { '/api': { target: 'http://127.0.0.1:' + port, changeOrigin: false } } },
  }
})
