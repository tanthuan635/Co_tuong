// Kiểu dữ liệu cốt lõi. Không import Vue ở bất kỳ file nào trong src/core.
//
// Hệ toạ độ:
//   board[row][col], row 0..9, col 0..8
//   row 0 = hàng trên cùng (phía Đen, rank 10 trong UCI)
//   row 9 = hàng dưới cùng (phía Đỏ, rank 1 trong UCI)
//   col 0 = cột a, col 8 = cột i
// Đỏ luôn ở dưới và đi trước.

export type Color = 'red' | 'black'
/** Lựa chọn màu ở sảnh: Đỏ, Đen hoặc bốc thăm khi vào ván. */
export type ColorChoice = Color | 'random'

export type PieceType =
  | 'king' // Tướng / Soái
  | 'advisor' // Sĩ
  | 'elephant' // Tượng
  | 'horse' // Mã
  | 'chariot' // Xe
  | 'cannon' // Pháo
  | 'pawn' // Tốt / Binh

export interface Piece {
  type: PieceType
  color: Color
}

export type Cell = Piece | null
export type Board = Cell[][] // 10 hàng x 9 cột

export interface Square {
  row: number
  col: number
}

export interface Move {
  from: Square
  to: Square
}

export interface Position {
  board: Board
  turn: Color
  halfmoveClock: number
  fullmoveNumber: number
}

export const ROWS = 10
export const COLS = 9

export const opposite = (c: Color): Color => (c === 'red' ? 'black' : 'red')
