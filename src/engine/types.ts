// Interface chung cho mọi AI. Phần game chỉ làm việc với interface này,
// không cần biết đối thủ là minimax tự viết hay Fairy-Stockfish.
// Vị trí truyền vào bằng FEN, nước đi trả về dạng UCI ("h3e3").

export interface SearchOptions {
  level: number // 1..5
  movetimeMs?: number
}

export interface Engine {
  readonly name: string
  init(): Promise<void>
  getBestMove(fen: string, opts: SearchOptions): Promise<string>
  stop(): void
  dispose(): void
}

/** Thông tin thêm về lần tìm nước (để hiển thị/đo đạc, không bắt buộc). */
export interface SearchInfo {
  depth: number
  score: number
  nodes: number
  timeMs: number
}

/** Nước đi trả về khi không còn nước hợp lệ (theo quy ước UCI). */
export const NO_MOVE = '(none)'

// Giao thức message giữa main thread và Web Worker
export type WorkerRequest =
  | { type: 'init' }
  | { type: 'search'; id: number; fen: string; opts: SearchOptions }
  | { type: 'stop' }

export type WorkerResponse =
  | { type: 'ready' }
  | { type: 'bestmove'; id: number; move: string; info?: SearchInfo }
  | { type: 'error'; id?: number; message: string }
