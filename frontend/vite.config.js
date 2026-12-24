import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'preload-stage', // every page needs the 3D code, so it loads alongside the app instead of after it
      transformIndexHtml: (html, { bundle = {} }) => Object.values(bundle)
        .filter((chunk) => chunk.facadeModuleId?.endsWith('/src/stage/index.js'))
        .map(({ fileName }) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `/${fileName}` }, injectTo: 'head' })),
    },
  ],
  base: '/',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: true,
  }
})
