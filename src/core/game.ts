// Ván đấu: lịch sử thế cờ + nước đi, dùng cho undo, luật hoà lặp lại và chiếu mãi.
// Hàm thuần: mọi thao tác trả về Game mới, không sửa Game cũ.

import { START_FEN, parseFen, toFen } from './fen'
import { getResult, isInCheck, isLegalMove, makeMove, type GameResult } from './rules'
import { opposite, type Color, type Move, type PieceType, type Position } from './types'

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

/**
 * Số nửa nước cần lùi khi bấm "Đi lại".
 * - `side` = màu người chơi khi đánh với máy: lùi về thế gần nhất (trước thế hiện tại) tới lượt người chơi,
 *   thường là 2 nửa nước (nước của máy + nước của mình), là 1 nếu máy chưa kịp đi. Không có thế nào như vậy
 *   (cầm Đen, máy mới đi nước đầu) thì 0 = không đi lại được.
 * - `side` = null (hai người chơi): lùi 1 nửa nước.
 */
export function undoPlies(game: Game, side: Color | null): number {
  const n = game.moves.length
  if (n === 0) return 0
  if (side === null) return 1
  for (let k = 1; k <= n; k++) if (game.positions[n - k]!.turn === side) return k
  return 0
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
 * Bên nào chiếu ở mọi nước của mình trong đoạn lặp (từ lần xuất hiện thứ nhất của thế cờ
 * hiện tại trong 3 lần gần nhất tới nay). Trả về null nếu không bên nào, hoặc cả hai bên.
 */
export function perpetualChecker(game: Game): Color | null {
  const key = positionKey(currentPosition(game))
  const n = game.positions.length - 1
  // Chỉ số các lần thế cờ hiện tại xuất hiện, lấy REPETITION_LIMIT lần gần nhất
  const occurrences: number[] = []
  for (let i = n; i >= 0 && occurrences.length < REPETITION_LIMIT; i--) {
    if (positionKey(game.positions[i]!) === key) occurrences.push(i)
  }
  if (occurrences.length < REPETITION_LIMIT) return null
  const start = occurrences[occurrences.length - 1]!

  // Nước thứ k (k = start..n-1) đưa ván tới positions[k + 1]; bên vừa đi chiếu nếu bên kia đang bị chiếu.
  const allChecks: Record<Color, boolean> = { red: true, black: true }
  for (let k = start; k < n; k++) {
    const after = game.positions[k + 1]!
    const mover = opposite(after.turn)
    if (!isInCheck(after, after.turn)) allChecks[mover] = false
  }
  if (allChecks.red === allChecks.black) return null
  return allChecks.red ? 'red' : 'black'
}

/**
 * Kết quả ván: chiếu bí / hết nước đi được ưu tiên. Khi một thế cờ lặp lại 3 lần:
 * nếu một bên chiếu ở mọi nước của mình trong đoạn lặp thì bên đó thua (chiếu mãi),
 * còn lại thì hoà. Chưa xét luật đuổi mãi. Cuối cùng là hoà do không ăn quân.
 */
export function gameResult(game: Game): GameResult {
  const result = getResult(currentPosition(game))
  if (result.status === 'checkmate' || result.status === 'stalemate') return result
  if (repetitionCount(game) >= REPETITION_LIMIT) {
    const checker = perpetualChecker(game)
    if (checker) return { status: 'perpetual-check', winner: opposite(checker) }
    return { status: 'draw', reason: 'repetition' }
  }
  return result
}

const CAPTURE_ORDER: readonly PieceType[] = ['chariot', 'cannon', 'horse', 'elephant', 'advisor', 'pawn', 'king']

/**
 * Các quân của bên đối phương mà `capturer` đã ăn (so thế bắt đầu với thế hiện tại),
 * sắp theo giá trị giảm dần.
 */
export function capturedBy(game: Game, capturer: Color): PieceType[] {
  const victim = opposite(capturer)
  const count = (pos: Position) => {
    const n = new Map<PieceType, number>()
    for (const row of pos.board) for (const p of row) if (p && p.color === victim) n.set(p.type, (n.get(p.type) ?? 0) + 1)
    return n
  }
  const before = count(game.positions[0]!)
  const now = count(currentPosition(game))
  const out: PieceType[] = []
  for (const t of CAPTURE_ORDER) {
    const lost = (before.get(t) ?? 0) - (now.get(t) ?? 0)
    for (let i = 0; i < lost; i++) out.push(t)
  }
  return out
}
