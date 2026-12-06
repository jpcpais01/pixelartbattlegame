import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  build: { target: 'es2022', chunkSizeWarningLimit: 2000, assetsInlineLimit: 0 },
  server: { host: true },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Aetherfall Tactics',
        short_name: 'Aetherfall',
        description: 'A pixel art auto-battler: draft heroes, fuse them, pick augments and watch them fight.',
        theme_color: '#0d0a17',
        background_color: '#0d0a17',
        display: 'fullscreen',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,json,woff2,ttf,mp3}'],
        maximumFileSizeToCacheInBytes: 16 * 1024 * 1024,
        // hero battle atlases (~1.5 MB each) load lazily when a hero first appears; cache them on first use
        globIgnores: ['art/heroes/!(*_ui).webp', 'audio/music_*.mp3'],
        runtimeCaching: [
          { urlPattern: /\/art\/heroes\/.*\.webp$/, handler: 'CacheFirst', options: { cacheName: 'hero-atlas', expiration: { maxEntries: 40 } } },
          { urlPattern: /\/audio\/music_.*\.mp3$/, handler: 'CacheFirst', options: { cacheName: 'music', expiration: { maxEntries: 4 } } },
        ],
      },
    }),
  ],
});
