// Ký hiệu nước đi kiểu Việt Nam, ví dụ "Pháo 2 bình 5", "Mã 8 tiến 7", "Xe 1 thoái 2".
//
// Quy ước:
//   - Cột đánh số 1–9 tính từ bên PHẢI của mỗi người chơi (Đỏ ở dưới: cột i = 1; Đen ở trên: cột a = 1).
//   - Hành động: "tiến" (về phía đối phương), "thoái" (lùi về), "bình" (đi ngang).
//   - Quân đi thẳng (Xe, Pháo, Tốt, Tướng): tiến/thoái thì số là số bước, bình thì số là cột đích.
//   - Quân đi chéo (Mã, Sĩ, Tượng): số luôn là cột đích.
//   - Hai quân cùng loại cùng cột: thay số cột bằng "trước"/"sau" (quân gần đối phương hơn là "trước").
//     Ba quân (chỉ có thể là Tốt): "trước"/"giữa"/"sau". Nhiều hơn: đánh số thứ tự từ trước ra sau.

import type { Color, Move, PieceType, Position } from './types'

const NAMES: Record<PieceType, string> = {
  king: 'Tướng',
  advisor: 'Sĩ',
  elephant: 'Tượng',
  horse: 'Mã',
  chariot: 'Xe',
  cannon: 'Pháo',
  pawn: 'Tốt',
}

const DIAGONAL: ReadonlySet<PieceType> = new Set(['horse', 'advisor', 'elephant'])

/** Số cột (1–9) theo góc nhìn của bên `color`. */
export const fileNumber = (color: Color, col: number): number => (color === 'red' ? 9 - col : col + 1)

/** Hàng càng nhỏ càng gần phía Đen; "tiến" của Đỏ là giảm hàng. */
const forwardness = (color: Color, row: number): number => (color === 'red' ? 9 - row : row)

/** Tên quân kèm số cột hoặc trước/sau/giữa. */
function pieceLabel(pos: Position, move: Move, type: PieceType, color: Color): string {
  const { row, col } = move.from
  // Các quân cùng loại, cùng màu, cùng cột, sắp xếp từ trước (gần đối phương) ra sau
  const sameFile: number[] = []
  for (let r = 0; r < 10; r++) {
    const p = pos.board[r]![col]
    if (p && p.type === type && p.color === color) sameFile.push(r)
  }
  if (sameFile.length < 2) return `${NAMES[type]} ${fileNumber(color, col)}`
  sameFile.sort((a, b) => forwardness(color, b) - forwardness(color, a))
  const idx = sameFile.indexOf(row)
  let tag: string
  if (sameFile.length === 2) tag = idx === 0 ? 'trước' : 'sau'
  else if (sameFile.length === 3) tag = ['trước', 'giữa', 'sau'][idx]!
  else tag = String(idx + 1)
  return `${NAMES[type]} ${tag}`
}

/** Ký hiệu của nước `move` đi từ thế `pos` (thế TRƯỚC khi đi). */
export function moveToVietnamese(pos: Position, move: Move): string {
  const piece = pos.board[move.from.row]?.[move.from.col]
  if (!piece) throw new Error('Không có quân ở ô xuất phát')
  const { type, color } = piece
  const label = pieceLabel(pos, move, type, color)

  const dForward = forwardness(color, move.to.row) - forwardness(color, move.from.row)
  if (dForward === 0) return `${label} bình ${fileNumber(color, move.to.col)}`
  const action = dForward > 0 ? 'tiến' : 'thoái'
  const amount = DIAGONAL.has(type) ? fileNumber(color, move.to.col) : Math.abs(dForward)
  return `${label} ${action} ${amount}`
}

/** Ký hiệu cho cả danh sách nước, bắt đầu từ thế `positions[i]` cho nước `moves[i]`. */
export function movesToVietnamese(positions: readonly Position[], moves: readonly Move[]): string[] {
  return moves.map((m, i) => moveToVietnamese(positions[i]!, m))
}

// ---- Ký hiệu viết tắt (dùng cho dải nước đi gọn trên điện thoại) ----
// "Pháo 2 bình 5" -> "P2-5", "Mã 8 tiến 7" -> "M8.7", "Xe 1 thoái 2" -> "X1/2", "Xe trước tiến 2" -> "Xt.2".
// Chữ quân: Tg Tướng, S Sĩ, T Tượng, M Mã, X Xe, P Pháo, B Tốt (binh). Dấu: "." tiến, "/" thoái, "-" bình.

const SHORT_NAMES: Record<string, string> = {
  Tướng: 'Tg',
  Sĩ: 'S',
  Tượng: 'T',
  Mã: 'M',
  Xe: 'X',
  Pháo: 'P',
  Tốt: 'B',
}
const SHORT_TAGS: Record<string, string> = { trước: 't', giữa: 'g', sau: 's' }
const SHORT_ACTIONS: Record<string, string> = { tiến: '.', thoái: '/', bình: '-' }

/** Rút gọn một ký hiệu do `moveToVietnamese` tạo ra. Chuỗi không đúng dạng thì trả lại nguyên văn. */
export function abbreviateVietnamese(full: string): string {
  const parts = full.split(' ')
  if (parts.length !== 4) return full
  const [name, tag, action, amount] = parts as [string, string, string, string]
  const n = SHORT_NAMES[name]
  const a = SHORT_ACTIONS[action]
  if (!n || !a) return full
  return `${n}${SHORT_TAGS[tag] ?? tag}${a}${amount}`
}
