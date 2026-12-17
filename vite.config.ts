import { defineConfig, loadEnv } from 'vite'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import {portfolioPlugin} from './web/portfolio/build'

export default defineConfig(({ mode }) => {
  const demo = mode === 'public-demo'
  const design = mode === 'design-system'
  const app = !demo && !design
  const port = app && (process.env.PORT || loadEnv(mode, process.cwd(), 'PORT').PORT || '3000')
  return {
    root: design ? 'web/design-system' : 'web',
    publicDir: design ? false : 'public',
    envDir: false,
    appType: app ? 'spa' : 'mpa',
    resolve: { alias: { '@': fileURLToPath(new URL('./web/src', import.meta.url)) } },
    plugins: [react(), tailwindcss(), app && portfolioPlugin()],
    build: {
      outDir: design ? '../../dist/design-system' : demo ? '../dist/public-demo' : '../dist/client',
      emptyOutDir: true,
      assetsInlineLimit: design ? 0 : undefined,
      rollupOptions: { output: { manualChunks: {
        react: ['react', 'react-dom/client'],
        ui: ['react-aria-components', 'class-variance-authority', 'cn'],
      } } },
    },
    server: { host: '127.0.0.1', proxy: app ? { '/api': { target: 'http://127.0.0.1:' + port, changeOrigin: false } } : undefined },
  }
})
