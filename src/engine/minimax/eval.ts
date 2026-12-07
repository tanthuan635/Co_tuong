// Hàm đánh giá tĩnh: giá trị quân + bảng điểm vị trí (piece-square table).
// Bảng viết theo góc nhìn Đỏ: row 9 là hàng cuối của Đỏ, row 0 là hàng cuối của Đen.
// Quân Đen dùng bảng lật theo hàng (xem board.ts).
//
// Mã loại quân trùng với board.ts: 1 tướng, 2 sĩ, 3 tượng, 4 mã, 5 xe, 6 pháo, 7 tốt.

/** Giá trị vật chất (centipawn-ish). Dùng chung cho MVV-LVA. */
export const PIECE_VALUE = [0, 0, 120, 120, 270, 600, 285, 30] as const

const centerDist = (col: number): number => Math.abs(col - 4)

function pawnBonus(row: number, col: number): number {
  if (row >= 5) {
    // Chưa qua sông: tốt ở hàng 6 (row 6) là vị trí ban đầu; tiến lên bờ sông một chút thì tốt hơn
    return row === 5 ? 5 : 0
  }
  // Qua sông: tốt mạnh gần gấp đôi, càng gần cung địch càng mạnh, hàng đáy thì yếu đi
  const byRow = [10, 45, 50, 40, 30][row]!
  const byCol = [0, 0, 5, 10, 15, 10, 5, 0, 0][col]!
  return 30 + byRow + byCol
}

function horseBonus(row: number, col: number): number {
  let b = 12 - 4 * centerDist(col)
  if (col === 0 || col === 8) b -= 10
  if (row === 9) b -= 15 // chưa ra quân
  if (row >= 1 && row <= 4) b += 15 // đã qua sông
  if (row >= 1 && row <= 2 && col >= 2 && col <= 6) b += 10 // áp sát cung địch
  return b
}

function chariotBonus(row: number, col: number): number {
  let b = 0
  if (row <= 4) b += 15 // qua sông
  if (row === 1 || row === 2) b += 5
  if (col === 3 || col === 5) b += 8 // lộ sườn cung
  if (col === 4) b += 4
  if (row === 9 && (col === 0 || col === 8)) b -= 10 // xe chưa ra
  return b
}

function cannonBonus(row: number, col: number): number {
  let b = 0
  if (col === 4) b += 15 // pháo đầu
  if (row === 7) b += 5 // vị trí phát triển tự nhiên
  if (row <= 2 && col >= 3 && col <= 5) b += 5
  if (row === 0) b -= 5
  return b
}

function kingBonus(row: number, col: number): number {
  // Tướng nên ở yên hàng cuối, giữa cung
  return -10 * (9 - row) - 5 * centerDist(col)
}

function advisorBonus(row: number, col: number): number {
  return row === 8 && col === 4 ? 5 : 0
}

function elephantBonus(row: number, col: number): number {
  return row === 7 && col === 4 ? 5 : 0
}

/** Giá trị của quân Đỏ loại `type` đứng tại (row, col). */
export function pieceSquareValue(type: number, row: number, col: number): number {
  const base = PIECE_VALUE[type] ?? 0
  switch (type) {
    case 1:
      return kingBonus(row, col)
    case 2:
      return base + advisorBonus(row, col)
    case 3:
      return base + elephantBonus(row, col)
    case 4:
      return base + horseBonus(row, col)
    case 5:
      return base + chariotBonus(row, col)
    case 6:
      return base + cannonBonus(row, col)
    case 7:
      return base + pawnBonus(row, col)
    default:
      return 0
  }
}

// ---- Tàn cuộc: mop-up ----
// Khi một bên hơn hẳn và bên kia gần như chỉ còn tướng, chỉ có giá trị quân thì search khó tìm
// được đường chiếu bí (chân trời quá xa). Cộng thêm điểm cho bên mạnh khi:
//   1. tướng địch bị đẩy ra xa trung tâm cung (góc/cạnh cung, dễ bị chiếu bí hơn),
//   2. quân tấn công của mình (xe, mã, pháo, tốt) áp sát tướng địch.

/** Bên mạnh phải hơn ít nhất chừng này điểm vật chất. */
export const MOPUP_MIN_ADVANTAGE = 250
/** Bên yếu còn không quá chừng này điểm vật chất (tướng + 2 sĩ + 2 tượng = 480). */
export const MOPUP_WEAK_MAX = 480
const MOPUP_KING_EDGE = 25
const MOPUP_PROXIMITY = 4

/**
 * Điểm mop-up theo góc nhìn Đỏ (dương = có lợi cho Đỏ). 0 nếu chưa phải tàn cuộc chênh lệch.
 * sq: mảng 90 ô (mã quân như board.ts), material: tổng giá trị quân mỗi bên, kingSq: ô tướng mỗi bên.
 */
export function mopUpBonus(sq: Int8Array, material: Int32Array, kingSq: Int32Array): number {
  const diff = material[0]! - material[1]!
  if (Math.abs(diff) < MOPUP_MIN_ADVANTAGE) return 0
  const strong = diff > 0 ? 0 : 1
  const weak = strong ^ 1
  if (material[weak]! > MOPUP_WEAK_MAX) return 0

  const wk = kingSq[weak]!
  const wr = (wk / 9) | 0
  const wc = wk % 9
  const centerRow = weak === 0 ? 8 : 1
  let bonus = MOPUP_KING_EDGE * (Math.abs(wr - centerRow) + Math.abs(wc - 4))

  const strongBit = strong << 3
  for (let s = 0; s < 90; s++) {
    const p = sq[s]!
    if (!p || (p & 8) !== strongBit) continue
    const t = p & 7
    if (t === 4 || t === 5 || t === 6 || t === 7) {
      const dist = Math.abs(((s / 9) | 0) - wr) + Math.abs((s % 9) - wc)
      bonus += MOPUP_PROXIMITY * (17 - dist)
    }
  }
  return strong === 0 ? bonus : -bonus
}
