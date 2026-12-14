import type { MetadataRoute } from 'next'

// Манифест на административния панел: "Инсталирай приложението" на телефона отваря Днес.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ReservAItion',
    short_name: 'ReservAItion',
    description: 'Резервации, гости и имоти на едно място',
    start_url: '/properties',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0a0a0a',
    theme_color: '#0a0a0a',
    lang: 'bg',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
