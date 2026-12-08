// Worker (ES module) bọc Fairy-Stockfish WASM, tự host ở /engine/.
// stockfish.js là script Emscripten (không phải ES module) nên được tải bằng fetch rồi chạy qua
// new Function. Các luồng con (pthread) do Emscripten tự tạo là classic worker và tự importScripts
// lại stockfish.js theo mainScriptUrlOrBlob.
//
// Giao thức: xem FairyRequest / FairyResponse bên dưới. Engine nói UCI qua postMessage.

/// <reference lib="webworker" />
import type { GameRequest, SearchInfo } from '../types'
import { parseBestMove, parseInfo, searchCommands, setupCommands } from './uci'

export type FairyRequest =
  | { type: 'init'; baseUrl: string; threads: number }
  | { type: 'search'; id: number; game: GameRequest; skillLevel: number; movetimeMs: number }
  | { type: 'stop' }

export type FairyResponse =
  | { type: 'ready' }
  | { type: 'bestmove'; id: number; move: string; info: SearchInfo | null }
  | { type: 'error'; id?: number; message: string }

interface StockfishInstance {
  postMessage(cmd: string): void
  addMessageListener(fn: (line: string) => void): void
}
type StockfishFactory = (opts: Record<string, unknown>) => Promise<StockfishInstance>

declare const self: DedicatedWorkerGlobalScope

const post = (msg: FairyResponse) => self.postMessage(msg)

let sf: StockfishInstance | null = null
/** Các hàm chờ dòng output thoả điều kiện. */
let waiters: { match: (line: string) => boolean; resolve: (line: string) => void }[] = []
let lineHandler: ((line: string) => void) | null = null

function onLine(line: string) {
  lineHandler?.(line)
  const hit = waiters.filter((w) => w.match(line))
  if (hit.length) {
    waiters = waiters.filter((w) => !hit.includes(w))
    for (const w of hit) w.resolve(line)
  }
}

const waitFor = (match: (line: string) => boolean) => new Promise<string>((resolve) => waiters.push({ match, resolve }))
const send = (cmd: string) => sf!.postMessage(cmd)

// Mỗi lần chỉ chạy một lệnh search; search mới phải đợi search cũ trả bestmove.
let busy: Promise<void> = Promise.resolve()
let searching = false

async function init(baseUrl: string, threads: number) {
  const engineDir = `${baseUrl}engine/`
  const res = await fetch(`${engineDir}stockfish.js`)
  if (!res.ok) throw new Error(`Không tải được stockfish.js (HTTP ${res.status})`)
  const source = await res.text()
  const factory = new Function(`${source}\nreturn Stockfish`)() as StockfishFactory
  if (typeof factory !== 'function') throw new Error('stockfish.js không đúng định dạng')

  // WebKit (Safari) chặn ngẫu nhiên các lần tạo worker lặp lại cùng một URL dưới COEP
  // ("Worker load was blocked by Cross-Origin-Embedder-Policy"). Emscripten tạo nhiều luồng con
  // từ cùng stockfish.worker.js, nên mỗi luồng con dùng một URL riêng; còn script chính được
  // đưa cho luồng con dưới dạng Blob thay vì tải lại qua mạng.
  let workerSeq = 0
  sf = await factory({
    locateFile: (file: string) =>
      file === 'stockfish.worker.js' ? `${engineDir}${file}?w=${++workerSeq}` : engineDir + file,
    mainScriptUrlOrBlob: new Blob([source], { type: 'text/javascript' }),
  })
  sf.addMessageListener(onLine)
  const uciok = waitFor((l) => l === 'uciok')
  send('uci')
  await uciok
  for (const cmd of setupCommands(threads)) send(cmd)
  const ready = waitFor((l) => l === 'readyok')
  send('isready')
  await ready
}

async function search(req: Extract<FairyRequest, { type: 'search' }>) {
  const startedAt = performance.now()
  let info: SearchInfo | null = null
  lineHandler = (line) => (info = parseInfo(line, info, startedAt))
  const best = waitFor((l) => l.startsWith('bestmove'))
  searching = true
  for (const cmd of searchCommands(req.game, req.skillLevel, req.movetimeMs)) send(cmd)
  const line = await best
  searching = false
  lineHandler = null
  post({ type: 'bestmove', id: req.id, move: parseBestMove(line) ?? '(none)', info })
}

self.onmessage = (e: MessageEvent<FairyRequest>) => {
  const req = e.data
  switch (req.type) {
    case 'init':
      init(req.baseUrl, req.threads).then(
        () => post({ type: 'ready' }),
        (err) => post({ type: 'error', message: err instanceof Error ? err.message : String(err) }),
      )
      break
    case 'search':
      busy = busy.then(() =>
        search(req).catch((err) =>
          post({ type: 'error', id: req.id, message: err instanceof Error ? err.message : String(err) }),
        ),
      )
      break
    case 'stop':
      // Engine sẽ trả bestmove ngay; phía main thread đã bỏ qua kết quả của lần tìm bị huỷ
      if (sf && searching) send('stop')
      break
  }
}
