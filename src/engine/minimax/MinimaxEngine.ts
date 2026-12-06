// Engine minimax chạy trong Web Worker (không bao giờ chạy trên main thread).

import type { Engine, GameRequest, SearchInfo, SearchOptions, WorkerRequest, WorkerResponse } from '../types'

interface Pending {
  resolve: (move: string) => void
  reject: (err: Error) => void
}

export class MinimaxEngine implements Engine {
  readonly name = 'Minimax'
  /** Thông tin của lần tìm nước gần nhất (độ sâu, điểm, thời gian). */
  lastInfo: SearchInfo | null = null

  private worker: Worker | null = null
  private ready: Promise<void> | null = null
  private nextId = 1
  private pending = new Map<number, Pending>()

  init(): Promise<void> {
    if (this.ready) return this.ready
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    this.worker = worker
    this.ready = new Promise<void>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
        const msg = e.data
        if (msg.type === 'ready') return resolve()
        if (msg.type === 'bestmove') {
          this.lastInfo = msg.info ?? null
          this.settle(msg.id, (p) => p.resolve(msg.move))
        } else if (msg.type === 'error') {
          const err = new Error(msg.message)
          if (msg.id === undefined) reject(err)
          else this.settle(msg.id, (p) => p.reject(err))
        }
      }
      worker.onerror = (e) => {
        const err = new Error(e.message || 'Lỗi worker')
        reject(err)
        this.rejectAll(err)
      }
    })
    this.send({ type: 'init' })
    return this.ready
  }

  async getBestMove(game: GameRequest, opts: SearchOptions): Promise<string> {
    await this.init()
    const id = this.nextId++
    return new Promise<string>((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.send({ type: 'search', id, game, opts })
    })
  }

  /** Huỷ lần tìm đang chạy. Search chạy đồng bộ trong worker nên phải terminate rồi tạo lại khi cần. */
  stop(): void {
    if (this.pending.size === 0) return
    this.terminate()
    this.rejectAll(new Error('stopped'))
  }

  dispose(): void {
    this.terminate()
    this.rejectAll(new Error('disposed'))
  }

  private terminate(): void {
    this.worker?.terminate()
    this.worker = null
    this.ready = null
  }

  private send(msg: WorkerRequest): void {
    this.worker?.postMessage(msg)
  }

  private settle(id: number, fn: (p: Pending) => void): void {
    const p = this.pending.get(id)
    if (!p) return
    this.pending.delete(id)
    fn(p)
  }

  private rejectAll(err: Error): void {
    for (const p of this.pending.values()) p.reject(err)
    this.pending.clear()
  }
}
