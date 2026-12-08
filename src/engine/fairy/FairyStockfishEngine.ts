// Engine Fairy-Stockfish (cấp 5), chạy trong Web Worker và nói chuyện bằng UCI.
// Chỉ nên import file này bằng dynamic import khi người chơi chọn cấp 5 (lazy-load).

import { getLevel } from '../levels'
import type { Engine, GameRequest, SearchInfo, SearchOptions } from '../types'
import { checkFairySupport, engineThreads } from './support'
import type { FairyRequest, FairyResponse } from './worker'

/** Thời gian tối đa để tải + khởi động engine (file wasm khoảng 1,6 MB, nén còn khoảng 0,6 MB). */
export const INIT_TIMEOUT_MS = 12_000
/** Ngoài movetime, chờ thêm chừng này trước khi coi engine bị treo. */
const SEARCH_GRACE_MS = 10_000
const DEFAULT_MOVETIME_MS = 2000

export class FairyUnsupportedError extends Error {}

interface Pending {
  resolve: (move: string) => void
  reject: (err: Error) => void
  timer: ReturnType<typeof setTimeout>
}

export class FairyStockfishEngine implements Engine {
  readonly name = 'Fairy-Stockfish'
  lastInfo: SearchInfo | null = null

  private worker: Worker | null = null
  private ready: Promise<void> | null = null
  private nextId = 1
  private pending = new Map<number, Pending>()

  init(): Promise<void> {
    if (this.ready) return this.ready

    const support = checkFairySupport()
    if (!support.ok) return Promise.reject(new FairyUnsupportedError(support.reason))

    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    this.worker = worker

    const ready = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.reset(new Error('engine bị reset'))
        reject(new Error(`Engine không tải xong trong ${INIT_TIMEOUT_MS / 1000} giây.`))
      }, INIT_TIMEOUT_MS)

      worker.onmessage = (e: MessageEvent<FairyResponse>) => {
        const msg = e.data
        if (msg.type === 'ready') {
          clearTimeout(timer)
          resolve()
        } else if (msg.type === 'bestmove') {
          this.lastInfo = msg.info
          this.settle(msg.id, (p) => p.resolve(msg.move))
        } else if (msg.type === 'error') {
          const err = new Error(msg.message)
          if (msg.id === undefined) {
            clearTimeout(timer)
            this.reset(err)
            reject(err)
          } else {
            this.settle(msg.id, (p) => p.reject(err))
          }
        }
      }
      worker.onerror = (e) => {
        clearTimeout(timer)
        const err = new Error(`Lỗi khi chạy engine: ${e.message || 'không rõ nguyên nhân'}`)
        this.reset(err)
        reject(err)
      }
    })
    this.ready = ready

    this.send({ type: 'init', baseUrl: import.meta.env.BASE_URL, threads: engineThreads() })
    return ready
  }

  async getBestMove(game: GameRequest, opts: SearchOptions): Promise<string> {
    await this.init()
    const cfg = getLevel(opts.level)
    const skillLevel = cfg.skillLevel ?? 20
    const movetimeMs = opts.movetimeMs ?? cfg.movetimeMs ?? DEFAULT_MOVETIME_MS
    const id = this.nextId++
    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        // Engine không trả lời: huỷ worker, lần sau sẽ tải lại
        this.reset(new Error('Engine không trả lời (quá thời gian).'))
      }, movetimeMs + SEARCH_GRACE_MS)
      this.pending.set(id, { resolve, reject, timer })
      this.send({ type: 'search', id, game, skillLevel, movetimeMs })
    })
  }

  /** Huỷ lần tìm đang chạy: engine dừng ngay, kết quả của lần đó bị bỏ qua. */
  stop(): void {
    if (this.pending.size === 0) return
    this.send({ type: 'stop' })
    this.rejectAll(new Error('stopped'))
  }

  dispose(): void {
    this.reset(new Error('disposed'))
  }

  private reset(err: Error): void {
    this.worker?.terminate()
    this.worker = null
    this.ready = null
    this.rejectAll(err)
  }

  private send(msg: FairyRequest): void {
    this.worker?.postMessage(msg)
  }

  private settle(id: number, fn: (p: Pending) => void): void {
    const p = this.pending.get(id)
    if (!p) return
    clearTimeout(p.timer)
    this.pending.delete(id)
    fn(p)
  }

  private rejectAll(err: Error): void {
    for (const p of this.pending.values()) {
      clearTimeout(p.timer)
      p.reject(err)
    }
    this.pending.clear()
  }
}
