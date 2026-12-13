/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { serviceWorker } from './scripts/sw-plugin.mjs'
import { buildMark } from './scripts/build-mark.mjs'

// COOP/COEP bật cross-origin isolation -> có SharedArrayBuffer,
// cần cho bản WASM đa luồng của Fairy-Stockfish.
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

export default defineConfig({
  // serviceWorker(): sinh dist/sw.js cho PWA (chơi offline), xem scripts/sw-plugin.mjs
  plugins: [vue(), buildMark(), serviceWorker()],
  server: { headers: isolationHeaders },
  preview: { headers: isolationHeaders },
  worker: { format: 'es' },
  test: {
    include: ['src/**/*.test.ts'],
  },
})
