import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import sharp from 'sharp'

const source = fileURLToPath(new URL('../../apps/web/src', import.meta.url))
const sample = new URL(
  '../../apps/web/public/maintenance/kitchen-leak-attachments.png',
  import.meta.url,
)
const shapes = [
  { name: 'landscape', width: 1600, height: 900 },
  { name: 'portrait', width: 900, height: 1200 },
  { name: 'square', width: 1000, height: 1000 },
]

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [
    react(),
    {
      name: 'local-demo-photos',
      async configureServer(server) {
        const photos = new Map<string, Buffer>(
          await Promise.all(
            shapes.map(
              async ({ name, width, height }) =>
                [
                  `/photos/${name}.jpg`,
                  await sharp(fileURLToPath(sample)).resize(width, height).jpeg().toBuffer(),
                ] as const,
            ),
          ),
        )
        server.middlewares.use((request, response, next) => {
          const photo = photos.get(request.url ?? '')
          if (!photo) return next()
          response.setHeader('Content-Type', 'image/jpeg')
          response.end(photo)
        })
      },
    },
  ],
  resolve: {
    alias: {
      '@shared': `${source}/shared`,
      '@modules': `${source}/modules`,
      '@': source,
      '@mui/material': fileURLToPath(
        new URL('../../apps/web/node_modules/@mui/material', import.meta.url),
      ),
    },
    dedupe: ['react', 'react-dom', '@emotion/react', '@emotion/styled'],
  },
  server: {
    host: '127.0.0.1',
    port: 4178,
    strictPort: true,
    fs: { allow: [fileURLToPath(new URL('../../', import.meta.url))] },
  },
})
