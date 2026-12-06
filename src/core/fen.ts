// FEN cờ tướng theo chuẩn Fairy-Stockfish / Pikafish:
//   chữ hoa = Đỏ, chữ thường = Đen
//   k tướng, a sĩ, b tượng, n mã, r xe, c pháo, p tốt
//   bên đi: "w" = Đỏ, "b" = Đen
// Ví dụ: rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1

import { COLS, ROWS, type Board, type Move, type Piece, type PieceType, type Position, type Square } from './types'

export const START_FEN = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1'

const CHAR_TO_TYPE: Record<string, PieceType> = {
  k: 'king',
  a: 'advisor',
  b: 'elephant',
  e: 'elephant', // một số định dạng dùng e/h
  n: 'horse',
  h: 'horse',
  r: 'chariot',
  c: 'cannon',
  p: 'pawn',
}

const TYPE_TO_CHAR: Record<PieceType, string> = {
  king: 'k',
  advisor: 'a',
  elephant: 'b',
  horse: 'n',
  chariot: 'r',
  cannon: 'c',
  pawn: 'p',
}

export function pieceToChar(p: Piece): string {
  const ch = TYPE_TO_CHAR[p.type]
  return p.color === 'red' ? ch.toUpperCase() : ch
}

export function charToPiece(ch: string): Piece | null {
  const type = CHAR_TO_TYPE[ch.toLowerCase()]
  if (!type) return null
  return { type, color: ch === ch.toUpperCase() ? 'red' : 'black' }
}

export function emptyBoard(): Board {
  return Array.from({ length: ROWS }, () => Array<Piece | null>(COLS).fill(null))
}

export function parseFen(fen: string): Position {
  const parts = fen.trim().split(/\s+/)
  const placement = parts[0]
  if (!placement) throw new Error('FEN rỗng')

  const rows = placement.split('/')
  if (rows.length !== ROWS) throw new Error(`FEN phải có ${ROWS} hàng, nhận ${rows.length}`)

  const board = emptyBoard()
  rows.forEach((rowStr, r) => {
    let c = 0
    for (const ch of rowStr) {
      if (/\d/.test(ch)) {
        c += Number(ch)
      } else {
        const piece = charToPiece(ch)
        if (!piece) throw new Error(`Ký tự quân không hợp lệ: "${ch}"`)
        if (c >= COLS) throw new Error(`Hàng ${r} vượt quá ${COLS} cột`)
        board[r]![c] = piece
        c++
      }
    }
    if (c !== COLS) throw new Error(`Hàng ${r} có ${c} cột, cần ${COLS}`)
  })

  const side = parts[1] ?? 'w'
  if (!['w', 'r', 'b'].includes(side)) throw new Error(`Bên đi không hợp lệ: "${side}"`)

  return {
    board,
    turn: side === 'b' ? 'black' : 'red',
    halfmoveClock: Number(parts[4] ?? 0),
    fullmoveNumber: Number(parts[5] ?? 1),
  }
}

export function toFen(pos: Position): string {
  const placement = pos.board
    .map((row) => {
      let out = ''
      let empty = 0
      for (const cell of row) {
        if (cell) {
          if (empty) out += empty
          empty = 0
          out += pieceToChar(cell)
        } else {
          empty++
        }
      }
      if (empty) out += empty
      return out
    })
    .join('/')
  const side = pos.turn === 'red' ? 'w' : 'b'
  return `${placement} ${side} - - ${pos.halfmoveClock} ${pos.fullmoveNumber}`
}

// ---- Nước đi dạng UCI: "h2e2", "a10a9" (cột a-i, hàng 1-10, hàng 1 ở phía Đỏ) ----

const FILES = 'abcdefghi'

export function squareToUci(sq: Square): string {
  return `${FILES[sq.col]}${ROWS - sq.row}`
}

export function moveToUci(m: Move): string {
  return squareToUci(m.from) + squareToUci(m.to)
}

export function uciToMove(uci: string): Move {
  const match = /^([a-i])(10|[1-9])([a-i])(10|[1-9])$/.exec(uci.trim())
  if (!match) throw new Error(`Nước đi UCI không hợp lệ: "${uci}"`)
  const [, f1, r1, f2, r2] = match
  return {
    from: { col: FILES.indexOf(f1!), row: ROWS - Number(r1) },
    to: { col: FILES.indexOf(f2!), row: ROWS - Number(r2) },
  }
}
