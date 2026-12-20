import path from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png', 'offline.html'],
      manifest: {
        name: 'Secret Santa 2026 · Rotaract Pune City Fortune',
        short_name: 'Secret Santa',
        description: 'A Little Mystery, A Lot of Magic.',
        theme_color: '#641E2B',
        background_color: '#FAF6EF',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'My Secret Santa', url: '/secret-santa' },
          { name: 'Anonymous chat', url: '/chat' },
        ],
      },
      workbox: {
        // Only the static app shell is precached. API traffic (assignments, OTP, messages)
        // is never cached by the service worker.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/uploads\//],
        runtimeCaching: [{ urlPattern: ({ url }) => url.pathname.startsWith('/api/') || url.hostname.endsWith('cloudinary.com'), handler: 'NetworkOnly' }],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  server: {
    proxy: {
      '/api': { target: 'http://localhost:8000', ws: true },
      '/uploads': { target: 'http://localhost:8000' },
    },
  },
  build: { chunkSizeWarningLimit: 700 },
})
