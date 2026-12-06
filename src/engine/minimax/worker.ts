// Web Worker chạy minimax. Nhận FEN, trả nước đi UCI (xem engine/types.ts).
// Search chạy đồng bộ nên worker không xử lý được 'stop' giữa chừng;
// MinimaxEngine.stop() sẽ terminate worker thay vào đó.

/// <reference lib="webworker" />
import { getLevel } from '../levels'
import { NO_MOVE, type WorkerRequest, type WorkerResponse } from '../types'
import { searchBestMove } from './search'

declare const self: DedicatedWorkerGlobalScope

const post = (msg: WorkerResponse) => self.postMessage(msg)

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const req = e.data
  switch (req.type) {
    case 'init':
      post({ type: 'ready' })
      break
    case 'search':
      try {
        const cfg = getLevel(req.opts.level)
        if (cfg.engine !== 'minimax') throw new Error(`Cấp ${cfg.level} không dùng minimax`)
        const r = searchBestMove(req.fen, {
          maxDepth: cfg.depth ?? 4,
          timeLimitMs: req.opts.movetimeMs ?? cfg.timeLimitMs ?? 2500,
          randomness: cfg.randomness,
        })
        post({
          type: 'bestmove',
          id: req.id,
          move: r.move ?? NO_MOVE,
          info: { depth: r.depth, score: r.score, nodes: r.nodes, timeMs: r.timeMs },
        })
      } catch (err) {
        post({ type: 'error', id: req.id, message: err instanceof Error ? err.message : String(err) })
      }
      break
    case 'stop':
      // Không làm gì: xem ghi chú đầu file
      break
  }
}
