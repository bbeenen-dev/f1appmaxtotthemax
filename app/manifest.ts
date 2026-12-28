import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'F1 Poule 2027',
    short_name: 'F1 2027',
    description: 'Formule 1 poule en voorspellingen voor seizoen 2027',
    start_url: '/',
    display: 'standalone',
    background_color: '#0f111a',
    theme_color: '#e10600',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
      },
      {
        src: '/icons/icon-512-maskable.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  }
}