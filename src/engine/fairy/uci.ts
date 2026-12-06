// Phần giao thức UCI dùng chung cho worker (trình duyệt) và script đấu thử (Node).

import type { GameRequest, SearchInfo } from '../types'

export const ENGINE_HASH_MB = 32

/** Các lệnh cấu hình sau 'uci', trước 'isready'. */
export function setupCommands(threads: number): string[] {
  return [
    'setoption name UCI_Variant value xiangqi',
    'setoption name Use NNUE value false', // không có file NNUE => dùng eval cổ điển
    `setoption name Threads value ${threads}`,
    `setoption name Hash value ${ENGINE_HASH_MB}`,
  ]
}

/** Các lệnh để tìm nước cho một ván. */
export function searchCommands(game: GameRequest, skillLevel: number, movetimeMs: number): string[] {
  const moves = game.moves.length ? ` moves ${game.moves.join(' ')}` : ''
  return [
    `setoption name Skill Level value ${skillLevel}`,
    `position fen ${game.startFen}${moves}`,
    `go movetime ${movetimeMs}`,
  ]
}

/** Đọc độ sâu / điểm từ dòng "info depth ... score cp|mate ...". */
export function parseInfo(line: string, prev: SearchInfo | null, startedAt: number): SearchInfo | null {
  if (!line.startsWith('info ') || !line.includes(' depth ')) return prev
  const depth = Number(/ depth (\d+)/.exec(line)?.[1] ?? prev?.depth ?? 0)
  const nodes = Number(/ nodes (\d+)/.exec(line)?.[1] ?? prev?.nodes ?? 0)
  const cp = / score cp (-?\d+)/.exec(line)
  const mate = / score mate (-?\d+)/.exec(line)
  let score = prev?.score ?? 0
  if (cp) score = Number(cp[1])
  else if (mate) score = Number(mate[1]) > 0 ? 30000 - Number(mate[1]) : -30000 - Number(mate[1])
  return { depth, nodes, score, timeMs: performance.now() - startedAt }
}

/** "bestmove h3e3 ponder ..." -> "h3e3"; "bestmove (none)" -> "(none)". */
export function parseBestMove(line: string): string | null {
  const m = /^bestmove (\S+)/.exec(line)
  return m ? m[1]! : null
}
