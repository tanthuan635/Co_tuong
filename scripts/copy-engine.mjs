// Copy Fairy-Stockfish (WASM) từ node_modules vào public/engine/ để tự host (không dùng CDN vì COEP).
// Chạy tự động sau `npm install` (postinstall).
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(root, 'node_modules', 'fairy-stockfish-nnue.wasm')
const dest = join(root, 'public', 'engine')
const FILES = ['stockfish.js', 'stockfish.wasm', 'stockfish.worker.js', 'Copying.txt', 'AUTHORS']

if (!existsSync(src)) {
  console.warn('[copy-engine] Không thấy fairy-stockfish-nnue.wasm trong node_modules, bỏ qua.')
  process.exit(0)
}
mkdirSync(dest, { recursive: true })
for (const f of FILES) copyFileSync(join(src, f), join(dest, f))
console.log(`[copy-engine] Đã copy ${FILES.length} file vào public/engine/`)
