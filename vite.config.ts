import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// La base es configurable para GitHub Pages (p. ej. BASE_PATH=/mi-repo/). Siempre con barra final.
const rawBase = process.env.BASE_PATH ?? '/'
const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string
}

// onnxruntime-web trae un runtime wasm para WebGPU (~24 MB) que Vite emite aunque no se use.
// El recorte va en CPU (device: 'cpu') y pide su wasm a /imgly/ (wasmPaths de @imgly/background-removal),
// así que se quita del build. Si algún día se activa WebGPU, hay que quitar este plugin.
function sinWasmWebGpu(): Plugin {
  return {
    name: 'sin-wasm-webgpu',
    enforce: 'post',
    generateBundle(_options, bundle) {
      for (const nombre of Object.keys(bundle)) {
        if (/ort-wasm-simd-threaded\.jsep-[\w-]+\.wasm$/.test(nombre)) delete bundle[nombre]
      }
    },
  }
}

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  worker: { plugins: () => [sinWasmWebGpu()] },
  plugins: [
    react(),
    sinWasmWebGpu(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        id: base,
        name: 'Armario',
        short_name: 'Armario',
        description: 'Tu armario en el móvil: guarda tu ropa y crea outfits que combinan.',
        lang: 'es',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#FBF8F6',
        theme_color: '#FBF8F6',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
        // Pesos de IA (~100 MB, sin extensión): se guardan al primer uso y luego van sin red.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/imgly/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'imgly-modelos',
              expiration: { maxEntries: 80 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/unit/**/*.test.ts'],
    // Hay pruebas de propiedades con cientos de armarios: en CI (2 núcleos) pasan de los 5 s por defecto.
    testTimeout: 60_000,
  },
})
