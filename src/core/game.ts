// Ván đấu: lịch sử thế cờ + nước đi, dùng cho undo và luật hoà lặp lại.
// Hàm thuần: mọi thao tác trả về Game mới, không sửa Game cũ.

import { START_FEN, parseFen, toFen } from './fen'
import { getResult, isLegalMove, makeMove, type GameResult } from './rules'
import type { Move, Position } from './types'

export interface Game {
  /** positions[0] là thế bắt đầu; positions[i + 1] = makeMove(positions[i], moves[i]). */
  readonly positions: readonly Position[]
  readonly moves: readonly Move[]
}

/** Số lần một thế cờ lặp lại thì xử hoà. */
export const REPETITION_LIMIT = 3

export function createGame(fen: string = START_FEN): Game {
  return { positions: [parseFen(fen)], moves: [] }
}

export function currentPosition(game: Game): Position {
  return game.positions[game.positions.length - 1]!
}

export function lastMove(game: Game): Move | null {
  return game.moves[game.moves.length - 1] ?? null
}

/** Đi một nước. Ném lỗi nếu nước không hợp lệ hoặc ván đã kết thúc. */
export function playMove(game: Game, move: Move): Game {
  if (gameResult(game).status !== 'ongoing') throw new Error('Ván cờ đã kết thúc')
  const pos = currentPosition(game)
  if (!isLegalMove(pos, move)) throw new Error('Nước đi không hợp lệ')
  return {
    positions: [...game.positions, makeMove(pos, move)],
    moves: [...game.moves, move],
  }
}

/** Đi lại `plies` nửa nước (mặc định 1). Không lùi quá thế bắt đầu. */
export function undo(game: Game, plies = 1): Game {
  const n = Math.min(Math.max(plies, 0), game.moves.length)
  if (n === 0) return game
  return {
    positions: game.positions.slice(0, game.positions.length - n),
    moves: game.moves.slice(0, game.moves.length - n),
  }
}

/** Khoá so sánh thế cờ: vị trí quân + bên đi (bỏ qua bộ đếm nước). */
export function positionKey(pos: Position): string {
  const [placement, side] = toFen(pos).split(' ')
  return `${placement} ${side}`
}

/** Số lần thế cờ hiện tại đã xuất hiện trong ván (tính cả lần hiện tại). */
export function repetitionCount(game: Game): number {
  const key = positionKey(currentPosition(game))
  return game.positions.reduce((n, p) => (positionKey(p) === key ? n + 1 : n), 0)
}

/**
 * Kết quả ván: chiếu bí / hết nước đi được ưu tiên, sau đó tới hoà lặp lại 3 lần
 * (bản đơn giản, chưa xét luật chiếu mãi / đuổi mãi), rồi hoà do không ăn quân.
 */
export function gameResult(game: Game): GameResult {
  const result = getResult(currentPosition(game))
  if (result.status === 'checkmate' || result.status === 'stalemate') return result
  if (repetitionCount(game) >= REPETITION_LIMIT) return { status: 'draw', reason: 'repetition' }
  return result
}
