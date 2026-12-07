// Luật cờ tướng (xem CLAUDE.md, bước 1).
// Mọi hàm phải thuần (pure): không sửa Position đầu vào.
// Ưu tiên đúng và dễ đọc; tối ưu tốc độ để sau (AI có thể dùng biểu diễn riêng).

import { COLS, ROWS, opposite, type Board, type Color, type Move, type Piece, type Position, type Square } from './types'

/** Số nửa nước liên tiếp không ăn quân thì xử hoà (50 nước mỗi bên). */
export const DRAW_HALFMOVES = 100

// ---- Tiện ích hình học ----

const ORTHO: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
]
const DIAG: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
]
/** Mã: [dr, dc] của nước đi và [lr, lc] của ô chân (ô bị cản). */
const HORSE: ReadonlyArray<readonly [number, number, number, number]> = [
  [-2, -1, -1, 0],
  [-2, 1, -1, 0],
  [2, -1, 1, 0],
  [2, 1, 1, 0],
  [-1, -2, 0, -1],
  [1, -2, 0, -1],
  [-1, 2, 0, 1],
  [1, 2, 0, 1],
]

const onBoard = (r: number, c: number): boolean => r >= 0 && r < ROWS && c >= 0 && c < COLS

const at = (board: Board, r: number, c: number): Piece | null => board[r]?.[c] ?? null

/** Cung 3×3: cột 3–5; Đen hàng 0–2, Đỏ hàng 7–9. */
export function inPalace(color: Color, r: number, c: number): boolean {
  if (c < 3 || c > 5) return false
  return color === 'red' ? r >= 7 && r <= 9 : r >= 0 && r <= 2
}

/** Ô (hàng r) thuộc phần sân nhà của `color` (chưa qua sông). Sông nằm giữa hàng 4 và 5. */
export function onOwnSide(color: Color, r: number): boolean {
  return color === 'red' ? r >= 5 : r <= 4
}

/** Hướng "tiến" theo hàng: Đỏ đi lên (row giảm), Đen đi xuống (row tăng). */
const forward = (color: Color): number => (color === 'red' ? -1 : 1)

// ---- Sinh nước đi ----

/** Nước đi giả hợp lệ của quân tại `from` (chưa kiểm tra tự chiếu tướng mình). */
export function pseudoLegalMovesFrom(pos: Position, from: Square): Move[] {
  const { board } = pos
  const piece = at(board, from.row, from.col)
  if (!piece) return []

  const { row: r, col: c } = from
  const color = piece.color
  const moves: Move[] = []

  /** Thêm nước đến (tr, tc) nếu ô trống hoặc có quân địch. */
  const tryAdd = (tr: number, tc: number): void => {
    if (!onBoard(tr, tc)) return
    const target = at(board, tr, tc)
    if (target && target.color === color) return
    moves.push({ from: { row: r, col: c }, to: { row: tr, col: tc } })
  }

  switch (piece.type) {
    case 'king':
      for (const [dr, dc] of ORTHO) {
        if (inPalace(color, r + dr, c + dc)) tryAdd(r + dr, c + dc)
      }
      break

    case 'advisor':
      for (const [dr, dc] of DIAG) {
        if (inPalace(color, r + dr, c + dc)) tryAdd(r + dr, c + dc)
      }
      break

    case 'elephant':
      for (const [dr, dc] of DIAG) {
        const tr = r + 2 * dr
        const tc = c + 2 * dc
        if (!onBoard(tr, tc) || !onOwnSide(color, tr)) continue // không qua sông
        if (at(board, r + dr, c + dc)) continue // mắt tượng bị cản
        tryAdd(tr, tc)
      }
      break

    case 'horse':
      for (const [dr, dc, lr, lc] of HORSE) {
        if (!onBoard(r + dr, c + dc)) continue
        if (at(board, r + lr, c + lc)) continue // cản chân mã
        tryAdd(r + dr, c + dc)
      }
      break

    case 'chariot':
      for (const [dr, dc] of ORTHO) {
        let tr = r + dr
        let tc = c + dc
        while (onBoard(tr, tc)) {
          const target = at(board, tr, tc)
          if (target) {
            if (target.color !== color) moves.push({ from: { row: r, col: c }, to: { row: tr, col: tc } })
            break
          }
          moves.push({ from: { row: r, col: c }, to: { row: tr, col: tc } })
          tr += dr
          tc += dc
        }
      }
      break

    case 'cannon':
      for (const [dr, dc] of ORTHO) {
        let tr = r + dr
        let tc = c + dc
        // Không ăn: đi như xe tới trước quân đầu tiên
        while (onBoard(tr, tc) && !at(board, tr, tc)) {
          moves.push({ from: { row: r, col: c }, to: { row: tr, col: tc } })
          tr += dr
          tc += dc
        }
        // (tr, tc) là ngòi (nếu có). Ăn: quân đầu tiên phía sau ngòi, phải là quân địch.
        tr += dr
        tc += dc
        while (onBoard(tr, tc)) {
          const target = at(board, tr, tc)
          if (target) {
            if (target.color !== color) moves.push({ from: { row: r, col: c }, to: { row: tr, col: tc } })
            break
          }
          tr += dr
          tc += dc
        }
      }
      break

    case 'pawn': {
      const f = forward(color)
      tryAdd(r + f, c) // luôn được tiến 1 ô
      if (!onOwnSide(color, r)) {
        // đã qua sông: được đi ngang
        tryAdd(r, c - 1)
        tryAdd(r, c + 1)
      }
      break
    }
  }

  return moves
}

/** Áp dụng nước đi, trả về Position mới (đổi lượt, cập nhật bộ đếm). Không kiểm tra hợp lệ. */
export function makeMove(pos: Position, move: Move): Position {
  const board = pos.board.map((row) => row.slice())
  const piece = at(board, move.from.row, move.from.col)
  if (!piece) throw new Error(`Không có quân ở ô (${move.from.row}, ${move.from.col})`)
  const captured = at(board, move.to.row, move.to.col)

  board[move.to.row]![move.to.col] = piece
  board[move.from.row]![move.from.col] = null

  return {
    board,
    turn: opposite(pos.turn),
    halfmoveClock: captured ? 0 : pos.halfmoveClock + 1,
    fullmoveNumber: pos.turn === 'black' ? pos.fullmoveNumber + 1 : pos.fullmoveNumber,
  }
}

export function findKing(board: Board, color: Color): Square | null {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = at(board, r, c)
      if (p && p.type === 'king' && p.color === color) return { row: r, col: c }
    }
  }
  return null
}

/** Tướng của `color` có đang bị chiếu không (bao gồm luật lộ mặt tướng). */
export function isInCheck(pos: Position, color: Color): boolean {
  const { board } = pos
  const king = findKing(board, color)
  if (!king) return false
  const { row: kr, col: kc } = king
  const enemy = opposite(color)
  const isEnemy = (p: Piece | null, type: Piece['type']): boolean => !!p && p.color === enemy && p.type === type

  // Xe, pháo, lộ mặt tướng: quét 4 hướng từ tướng
  for (const [dr, dc] of ORTHO) {
    let r = kr + dr
    let c = kc + dc
    let screens = 0 // số quân đã gặp trên đường
    while (onBoard(r, c)) {
      const p = at(board, r, c)
      if (p) {
        if (screens === 0) {
          if (isEnemy(p, 'chariot')) return true
          if (dc === 0 && isEnemy(p, 'king')) return true // lộ mặt tướng
        } else {
          if (isEnemy(p, 'cannon')) return true
          break
        }
        screens++
      }
      r += dr
      c += dc
    }
  }

  // Mã: mã địch ở (kr+dr, kc+dc) nhảy về tướng theo hướng ngược lại; chân mã nằm kề ô của mã.
  for (const [dr, dc, lr, lc] of HORSE) {
    const hr = kr - dr
    const hc = kc - dc
    if (!isEnemy(at(board, hr, hc), 'horse')) continue
    // Mã đi (dr, dc) từ (hr, hc) tới tướng, chân mã ở (hr+lr, hc+lc)
    if (!at(board, hr + lr, hc + lc)) return true
  }

  // Tốt: tốt địch đứng ngay trước mặt tướng (theo hướng tiến của nó), hoặc ngang tướng khi đã qua sông
  const ef = forward(enemy)
  if (isEnemy(at(board, kr - ef, kc), 'pawn')) return true
  for (const dc of [-1, 1]) {
    if (isEnemy(at(board, kr, kc + dc), 'pawn') && !onOwnSide(enemy, kr)) return true
  }

  // Sĩ, tượng không thể chiếu (bị giới hạn ở sân nhà); hai tướng không thể đứng kề nhau.
  return false
}

/** Toàn bộ nước đi hợp lệ của quân tại `from` (chỉ khi đến lượt quân đó). */
export function legalMovesFrom(pos: Position, from: Square): Move[] {
  const piece = at(pos.board, from.row, from.col)
  if (!piece || piece.color !== pos.turn) return []
  return pseudoLegalMovesFrom(pos, from).filter((m) => !isInCheck(makeMove(pos, m), pos.turn))
}

/** Toàn bộ nước đi hợp lệ của bên đang đi. */
export function legalMoves(pos: Position): Move[] {
  const moves: Move[] = []
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = at(pos.board, r, c)
      if (p && p.color === pos.turn) moves.push(...legalMovesFrom(pos, { row: r, col: c }))
    }
  }
  return moves
}

export function isLegalMove(pos: Position, move: Move): boolean {
  return legalMovesFrom(pos, move.from).some((m) => m.to.row === move.to.row && m.to.col === move.to.col)
}

export type GameResult =
  | { status: 'ongoing' }
  | { status: 'checkmate'; winner: Color }
  | { status: 'stalemate'; winner: Color } // cờ tướng: hết nước đi = thua
  | { status: 'perpetual-check'; winner: Color } // bên còn lại thua do chiếu mãi (xem core/game.ts)
  | { status: 'draw'; reason: 'fifty-move' | 'repetition' }

/**
 * Kết quả ván cờ chỉ dựa trên thế cờ hiện tại.
 * Hoà do lặp nước cần lịch sử ván đấu nên chưa xử lý ở đây.
 */
export function getResult(pos: Position): GameResult {
  if (legalMoves(pos).length === 0) {
    const winner = opposite(pos.turn)
    return isInCheck(pos, pos.turn) ? { status: 'checkmate', winner } : { status: 'stalemate', winner }
  }
  if (pos.halfmoveClock >= DRAW_HALFMOVES) return { status: 'draw', reason: 'fifty-move' }
  return { status: 'ongoing' }
}

/** Đếm số nút lá ở độ sâu `depth` (dùng để kiểm tra bộ sinh nước đi). */
export function perft(pos: Position, depth: number): number {
  if (depth <= 0) return 1
  const moves = legalMoves(pos)
  if (depth === 1) return moves.length
  let total = 0
  for (const m of moves) total += perft(makeMove(pos, m), depth - 1)
  return total
}
