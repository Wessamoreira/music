import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false,
      injectManifest: { globPatterns: ['**/*.{js,css,html,png,webp,webmanifest}'] },
      manifest: {
        id: './',
        name: 'Acervo — Minha música',
        short_name: 'Acervo',
        description: 'Sua biblioteca musical pessoal.',
        lang: 'pt-BR',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#08080a',
        theme_color: '#08080a',
        icons: [
          { src: 'icons/acervo-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/acervo-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/acervo-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
