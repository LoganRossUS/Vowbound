import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // relative base: works served from a domain root OR a subpath (GitHub Pages project sites)
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        name: 'Vowbound', short_name: 'Vowbound',
        description: 'Ironsworn + Delve solo play companion',
        theme_color: '#141618', background_color: '#141618',
        display: 'standalone', start_url: '.',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }
        ]
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,jpg,jpeg,svg,woff2,wasm,json}'], maximumFileSizeToCacheInBytes: 8388608 }
    })
  ]
})
