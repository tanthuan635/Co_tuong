// Interface chung cho mọi AI. Phần game chỉ làm việc với interface này,
// không cần biết đối thủ là minimax tự viết hay Fairy-Stockfish.
// Vị trí truyền vào bằng FEN bắt đầu + danh sách nước đã đi (UCI), giống lệnh
// "position fen ... moves ..." của UCI; nhờ có lịch sử, engine tránh được hoà do lặp nước.
// Nước đi trả về dạng UCI ("h3e3").

/** Ván đấu gửi cho engine: thế bắt đầu + các nước đã đi. */
export interface GameRequest {
  startFen: string
  moves: string[]
}

export interface SearchOptions {
  level: number // 1..5
  movetimeMs?: number
}

export interface Engine {
  readonly name: string
  init(): Promise<void>
  getBestMove(game: GameRequest, opts: SearchOptions): Promise<string>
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
  | { type: 'search'; id: number; game: GameRequest; opts: SearchOptions }
  | { type: 'stop' }

export type WorkerResponse =
  | { type: 'ready' }
  | { type: 'bestmove'; id: number; move: string; info?: SearchInfo }
  | { type: 'error'; id?: number; message: string }
