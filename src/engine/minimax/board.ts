// Bàn cờ mutable cho engine: mảng 1 chiều 90 ô (sq = row * 9 + col), make/unmake tại chỗ.
// Cùng hệ toạ độ với core (row 0 phía Đen). Bảng nước đi tính sẵn một lần khi load module.
//
// Mã quân: type | color, type 1..7, color 0 = Đỏ, 8 = Đen. 0 = ô trống.
// Nước đi mã hoá thành số nguyên: from | (to << 7).

import { parseFen } from '../../core/fen'
import type { PieceType } from '../../core/types'
import { PIECE_VALUE, mopUpBonus, pieceSquareValue } from './eval'

export const KING = 1
export const ADVISOR = 2
export const ELEPHANT = 3
export const HORSE = 4
export const CHARIOT = 5
export const CANNON = 6
export const PAWN = 7

export const RED = 0
export const BLACK = 1
export type Side = 0 | 1

export const BLACK_BIT = 8
export const NB_SQ = 90
/** Số nửa nước tối đa trong lịch sử (ván đấu + độ sâu search). */
const MAX_HISTORY = 8192

const TYPE_CODE: Record<PieceType, number> = {
  king: KING,
  advisor: ADVISOR,
  elephant: ELEPHANT,
  horse: HORSE,
  chariot: CHARIOT,
  cannon: CANNON,
  pawn: PAWN,
}

export const pieceType = (p: number): number => p & 7
export const pieceSide = (p: number): Side => (p >> 3) as Side
export const makePiece = (type: number, side: Side): number => type | (side << 3)

export const moveFrom = (m: number): number => m & 127
export const moveTo = (m: number): number => m >> 7
export const encodeMove = (from: number, to: number): number => from | (to << 7)

// ---------------------------------------------------------------------------
// Bảng tính sẵn
// ---------------------------------------------------------------------------

const rowOf = (sq: number): number => (sq / 9) | 0
const colOf = (sq: number): number => sq % 9
const onBoard = (r: number, c: number): boolean => r >= 0 && r < 10 && c >= 0 && c < 9
const inPalace = (side: Side, r: number, c: number): boolean =>
  c >= 3 && c <= 5 && (side === RED ? r >= 7 && r <= 9 : r >= 0 && r <= 2)
const ownHalf = (side: Side, r: number): boolean => (side === RED ? r >= 5 : r <= 4)

function table<T>(make: (sq: number) => T): T[] {
  return Array.from({ length: NB_SQ }, (_, sq) => make(sq))
}

const ORTHO = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const

/** KING_MOVES[side][sq]: các ô tướng đi tới được (trong cung). */
const KING_MOVES: number[][][] = [RED, BLACK].map((side) =>
  table((sq) => {
    const r = rowOf(sq)
    const c = colOf(sq)
    return ORTHO.filter(([dr, dc]) => inPalace(side as Side, r + dr, c + dc)).map(([dr, dc]) => (r + dr) * 9 + c + dc)
  }),
)

const ADVISOR_MOVES: number[][][] = [RED, BLACK].map((side) =>
  table((sq) => {
    const r = rowOf(sq)
    const c = colOf(sq)
    const out: number[] = []
    for (const dr of [-1, 1]) for (const dc of [-1, 1]) if (inPalace(side as Side, r + dr, c + dc)) out.push((r + dr) * 9 + c + dc)
    return out
  }),
)

/** Cặp [đích, mắt tượng] nối tiếp nhau trong mảng. */
const ELEPHANT_MOVES: number[][][] = [RED, BLACK].map((side) =>
  table((sq) => {
    const r = rowOf(sq)
    const c = colOf(sq)
    const out: number[] = []
    for (const dr of [-1, 1])
      for (const dc of [-1, 1]) {
        const tr = r + 2 * dr
        const tc = c + 2 * dc
        if (onBoard(tr, tc) && ownHalf(side as Side, tr)) out.push(tr * 9 + tc, (r + dr) * 9 + c + dc)
      }
    return out
  }),
)

const HORSE_DELTAS = [
  [-2, -1, -1, 0],
  [-2, 1, -1, 0],
  [2, -1, 1, 0],
  [2, 1, 1, 0],
  [-1, -2, 0, -1],
  [1, -2, 0, -1],
  [-1, 2, 0, 1],
  [1, 2, 0, 1],
] as const

/** Cặp [đích, chân mã]. */
const HORSE_MOVES: number[][] = table((sq) => {
  const r = rowOf(sq)
  const c = colOf(sq)
  const out: number[] = []
  for (const [dr, dc, lr, lc] of HORSE_DELTAS)
    if (onBoard(r + dr, c + dc)) out.push((r + dr) * 9 + c + dc, (r + lr) * 9 + c + lc)
  return out
})

/** Cặp [ô mã đứng, chân mã] của các con mã có thể nhảy tới sq. */
const HORSE_ATTACKERS: number[][] = table(() => [])
for (let from = 0; from < NB_SQ; from++) {
  const mv = HORSE_MOVES[from]!
  for (let i = 0; i < mv.length; i += 2) HORSE_ATTACKERS[mv[i]!]!.push(from, mv[i + 1]!)
}

const PAWN_MOVES: number[][][] = [RED, BLACK].map((side) =>
  table((sq) => {
    const r = rowOf(sq)
    const c = colOf(sq)
    const f = side === RED ? -1 : 1
    const out: number[] = []
    if (onBoard(r + f, c)) out.push((r + f) * 9 + c)
    if (!ownHalf(side as Side, r)) {
      if (c > 0) out.push(sq - 1)
      if (c < 8) out.push(sq + 1)
    }
    return out
  }),
)

/** PAWN_ATTACKERS[side][sq]: các ô mà tốt của `side` đứng đó thì tấn công được sq. */
const PAWN_ATTACKERS: number[][][] = [RED, BLACK].map((side) => {
  const t: number[][] = table(() => [])
  for (let from = 0; from < NB_SQ; from++) for (const to of PAWN_MOVES[side]![from]!) t[to]!.push(from)
  return t
})

/** RAYS[sq][dir]: các ô theo hướng dir (0 lên, 1 xuống, 2 trái, 3 phải), gần trước xa sau. */
const RAYS: number[][][] = table((sq) =>
  ORTHO.map(([dr, dc]) => {
    const out: number[] = []
    let r = rowOf(sq) + dr
    let c = colOf(sq) + dc
    while (onBoard(r, c)) {
      out.push(r * 9 + c)
      r += dr
      c += dc
    }
    return out
  }),
)

// ---- Zobrist (PRNG cố định để kết quả lặp lại được) ----

let seed = 0x9e3779b9
function rand32(): number {
  seed ^= seed << 13
  seed ^= seed >>> 17
  seed ^= seed << 5
  return seed >>> 0
}
const ZOBRIST_LO = new Uint32Array(16 * NB_SQ).map(() => rand32())
const ZOBRIST_HI = new Uint32Array(16 * NB_SQ).map(() => rand32())
const ZOBRIST_SIDE_LO = rand32()
const ZOBRIST_SIDE_HI = rand32()

/** PSQ[piece * 90 + sq]: giá trị quân + vị trí, góc nhìn Đỏ (quân Đen mang dấu âm). */
const PSQ = new Int32Array(16 * NB_SQ)
for (let t = KING; t <= PAWN; t++) {
  for (let sq = 0; sq < NB_SQ; sq++) {
    PSQ[makePiece(t, RED) * NB_SQ + sq] = pieceSquareValue(t, rowOf(sq), colOf(sq))
    // Đen: lật theo hàng
    PSQ[makePiece(t, BLACK) * NB_SQ + sq] = -pieceSquareValue(t, 9 - rowOf(sq), colOf(sq))
  }
}

// ---------------------------------------------------------------------------
// Bàn cờ
// ---------------------------------------------------------------------------

export class EngineBoard {
  readonly sq = new Int8Array(NB_SQ)
  side: Side = RED
  readonly kingSq = new Int32Array(2)
  hashLo = 0
  hashHi = 0
  /** Điểm vật chất + vị trí, góc nhìn Đỏ, cập nhật dần trong make/unmake. */
  psq = 0
  /** Tổng giá trị quân (không tính tướng) của mỗi bên, cập nhật dần. */
  readonly material = new Int32Array(2)
  /** Bật điểm tàn cuộc "mop-up" (ép tướng địch, áp sát quân) khi một bên hơn hẳn. */
  mopUp = true

  // Lịch sử hash các thế cờ trước thế hiện tại (cả nước của ván lẫn nước trong cây search),
  // dùng để phát hiện lặp lại. histIrr[i] = chỉ số nhỏ nhất còn so sánh được kể từ thế i
  // (nước ăn quân không thể đảo ngược nên thế trước đó không bao giờ lặp lại được).
  private readonly histLo = new Int32Array(MAX_HISTORY)
  private readonly histHi = new Int32Array(MAX_HISTORY)
  private readonly histIrr = new Int32Array(MAX_HISTORY)
  private histLen = 0
  /** checkFlags[i] = 1 nếu ở thế thứ i (thế hiện tại là i = histLen) bên đi đang bị chiếu. Search ghi vào. */
  private readonly checkFlags = new Uint8Array(MAX_HISTORY + 1)

  static fromFen(fen: string): EngineBoard {
    const pos = parseFen(fen)
    const b = new EngineBoard()
    for (let r = 0; r < 10; r++)
      for (let c = 0; c < 9; c++) {
        const p = pos.board[r]![c]
        if (p) b.put(r * 9 + c, makePiece(TYPE_CODE[p.type], p.color === 'red' ? RED : BLACK))
      }
    if (pos.turn === 'black') {
      b.side = BLACK
      b.hashLo ^= ZOBRIST_SIDE_LO
      b.hashHi ^= ZOBRIST_SIDE_HI
    }
    return b
  }

  private put(s: number, p: number): void {
    this.sq[s] = p
    this.hashLo ^= ZOBRIST_LO[p * NB_SQ + s]!
    this.hashHi ^= ZOBRIST_HI[p * NB_SQ + s]!
    this.psq += PSQ[p * NB_SQ + s]!
    this.material[pieceSide(p)]! += PIECE_VALUE[pieceType(p)]!
    if (pieceType(p) === KING) this.kingSq[pieceSide(p)] = s
  }

  /** Điểm theo góc nhìn bên đang đi. */
  evaluate(): number {
    let score = this.psq
    if (this.mopUp) score += mopUpBonus(this.sq, this.material, this.kingSq)
    return this.side === RED ? score : -score
  }

  /** Đi nước m, trả về quân bị ăn (0 nếu không ăn) để dùng cho unmake. */
  makeMove(m: number): number {
    const from = m & 127
    const to = m >> 7
    const sq = this.sq
    const p = sq[from]!
    const cap = sq[to]!
    const h = this.histLen
    this.histLo[h] = this.hashLo
    this.histHi[h] = this.hashHi
    this.histIrr[h] = cap ? h + 1 : h === 0 ? 0 : this.histIrr[h - 1]!
    this.histLen = h + 1
    let lo = this.hashLo ^ ZOBRIST_LO[p * NB_SQ + from]! ^ ZOBRIST_LO[p * NB_SQ + to]! ^ ZOBRIST_SIDE_LO
    let hi = this.hashHi ^ ZOBRIST_HI[p * NB_SQ + from]! ^ ZOBRIST_HI[p * NB_SQ + to]! ^ ZOBRIST_SIDE_HI
    this.psq += PSQ[p * NB_SQ + to]! - PSQ[p * NB_SQ + from]!
    if (cap) {
      lo ^= ZOBRIST_LO[cap * NB_SQ + to]!
      hi ^= ZOBRIST_HI[cap * NB_SQ + to]!
      this.psq -= PSQ[cap * NB_SQ + to]!
      this.material[cap >> 3]! -= PIECE_VALUE[cap & 7]!
    }
    this.hashLo = lo
    this.hashHi = hi
    sq[to] = p
    sq[from] = 0
    if ((p & 7) === KING) this.kingSq[p >> 3] = to
    this.side = (this.side ^ 1) as Side
    return cap
  }

  unmakeMove(m: number, cap: number): void {
    this.histLen--
    const from = m & 127
    const to = m >> 7
    const sq = this.sq
    const p = sq[to]!
    let lo = this.hashLo ^ ZOBRIST_LO[p * NB_SQ + from]! ^ ZOBRIST_LO[p * NB_SQ + to]! ^ ZOBRIST_SIDE_LO
    let hi = this.hashHi ^ ZOBRIST_HI[p * NB_SQ + from]! ^ ZOBRIST_HI[p * NB_SQ + to]! ^ ZOBRIST_SIDE_HI
    this.psq -= PSQ[p * NB_SQ + to]! - PSQ[p * NB_SQ + from]!
    if (cap) {
      lo ^= ZOBRIST_LO[cap * NB_SQ + to]!
      hi ^= ZOBRIST_HI[cap * NB_SQ + to]!
      this.psq += PSQ[cap * NB_SQ + to]!
      this.material[cap >> 3]! += PIECE_VALUE[cap & 7]!
    }
    this.hashLo = lo
    this.hashHi = hi
    sq[from] = p
    sq[to] = cap
    if ((p & 7) === KING) this.kingSq[p >> 3] = from
    this.side = (this.side ^ 1) as Side
  }

  /**
   * Thế cờ hiện tại đã từng xuất hiện (cùng bên đi) kể từ nước ăn quân gần nhất chưa.
   * Chỉ so các thế cách nhau số chẵn nửa nước, vì hash có chứa bên đi.
   */
  isRepetition(): boolean {
    return this.repetitionIndex() >= 0
  }

  /** Chỉ số của lần xuất hiện gần nhất của thế cờ hiện tại trong lịch sử, -1 nếu chưa lặp. */
  repetitionIndex(): number {
    const n = this.histLen
    if (n < 4) return -1
    const lo = this.hashLo
    const hi = this.hashHi
    const stop = this.histIrr[n - 1]!
    for (let i = n - 4; i >= stop; i -= 2) if (this.histLo[i] === lo && this.histHi[i] === hi) return i
    return -1
  }

  /** Ghi lại thế cờ hiện tại bên đi có đang bị chiếu không (dùng cho luật chiếu mãi). */
  markCheck(inCheck: boolean): void {
    this.checkFlags[this.histLen] = inCheck ? 1 : 0
  }

  /**
   * Luật chiếu mãi cho chu kỳ lặp từ thế `from` (kết quả của repetitionIndex) tới thế hiện tại.
   * Cần markCheck đã được gọi cho mọi thế trong chu kỳ, kể cả thế hiện tại.
   * Trả về 1 nếu bên đang đi thắng (đối phương chiếu ở mọi nước), -1 nếu bên đang đi thua
   * (chính mình chiếu ở mọi nước), 0 nếu hoà.
   */
  perpetualOutcome(from: number): number {
    const n = this.histLen
    const flags = this.checkFlags
    // Thế n, n-2, ... do đối phương đi tới: bên đang đi bị chiếu ở đó => đối phương đã chiếu
    let opponentAlwaysChecks = true
    for (let k = n; k > from; k -= 2) if (!flags[k]) opponentAlwaysChecks = false
    let selfAlwaysChecks = true
    for (let k = n - 1; k > from; k -= 2) if (!flags[k]) selfAlwaysChecks = false
    if (opponentAlwaysChecks === selfAlwaysChecks) return 0
    return opponentAlwaysChecks ? 1 : -1
  }

  /** Nước "bỏ lượt" cho null-move pruning: chỉ đổi bên đi. */
  makeNull(): void {
    this.side = (this.side ^ 1) as Side
    this.hashLo ^= ZOBRIST_SIDE_LO
    this.hashHi ^= ZOBRIST_SIDE_HI
  }

  unmakeNull(): void {
    this.makeNull()
  }

  /** Bên đang đi còn quân mạnh (xe/mã/pháo) không; tránh null-move ở tàn cuộc dễ bị zugzwang. */
  hasMajorPieces(side: Side = this.side): boolean {
    const bit = side << 3
    for (let s = 0; s < NB_SQ; s++) {
      const p = this.sq[s]!
      if (p && (p & 8) === bit) {
        const t = p & 7
        if (t === CHARIOT || t === HORSE || t === CANNON) return true
      }
    }
    return false
  }

  /** Ô `s` có bị bên `by` tấn công không. Chỉ dùng cho ô tướng (gồm luật lộ mặt tướng). */
  isAttacked(s: number, by: Side): boolean {
    const sq = this.sq
    const byBit = by << 3
    const rays = RAYS[s]!
    for (let dir = 0; dir < 4; dir++) {
      const ray = rays[dir]!
      let i = 0
      // quân đầu tiên
      for (; i < ray.length; i++) if (sq[ray[i]!]) break
      if (i === ray.length) continue
      const p = sq[ray[i]!]!
      if (p === (CHARIOT | byBit)) return true
      if (dir < 2 && p === (KING | byBit)) return true // lộ mặt tướng
      // quân thứ hai (sau ngòi)
      for (i++; i < ray.length; i++) {
        const q = sq[ray[i]!]!
        if (q) {
          if (q === (CANNON | byBit)) return true
          break
        }
      }
    }
    const ha = HORSE_ATTACKERS[s]!
    const horse = HORSE | byBit
    for (let i = 0; i < ha.length; i += 2) if (sq[ha[i]!] === horse && !sq[ha[i + 1]!]) return true
    const pawn = PAWN | byBit
    for (const from of PAWN_ATTACKERS[by]![s]!) if (sq[from] === pawn) return true
    return false
  }

  inCheck(side: Side = this.side): boolean {
    return this.isAttacked(this.kingSq[side]!, (side ^ 1) as Side)
  }

  /** Sinh nước giả hợp lệ vào `out` (nối thêm). capturesOnly: chỉ sinh nước ăn quân. */
  generate(out: number[], capturesOnly = false): void {
    const sq = this.sq
    const side = this.side
    for (let from = 0; from < NB_SQ; from++) {
      const p = sq[from]!
      if (!p || p >> 3 !== side) continue
      switch (p & 7) {
        case KING:
          this.addList(out, from, KING_MOVES[side]![from]!, capturesOnly)
          break
        case ADVISOR:
          this.addList(out, from, ADVISOR_MOVES[side]![from]!, capturesOnly)
          break
        case PAWN:
          this.addList(out, from, PAWN_MOVES[side]![from]!, capturesOnly)
          break
        case ELEPHANT: {
          const mv = ELEPHANT_MOVES[side]![from]!
          for (let i = 0; i < mv.length; i += 2) if (!sq[mv[i + 1]!]) this.add(out, from, mv[i]!, capturesOnly)
          break
        }
        case HORSE: {
          const mv = HORSE_MOVES[from]!
          for (let i = 0; i < mv.length; i += 2) if (!sq[mv[i + 1]!]) this.add(out, from, mv[i]!, capturesOnly)
          break
        }
        case CHARIOT: {
          const rays = RAYS[from]!
          for (let dir = 0; dir < 4; dir++) {
            for (const to of rays[dir]!) {
              const t = sq[to]!
              if (!t) {
                if (!capturesOnly) out.push(from | (to << 7))
                continue
              }
              if (t >> 3 !== side) out.push(from | (to << 7))
              break
            }
          }
          break
        }
        case CANNON: {
          const rays = RAYS[from]!
          for (let dir = 0; dir < 4; dir++) {
            const ray = rays[dir]!
            let i = 0
            for (; i < ray.length; i++) {
              const to = ray[i]!
              if (sq[to]) break
              if (!capturesOnly) out.push(from | (to << 7))
            }
            for (i++; i < ray.length; i++) {
              const to = ray[i]!
              const t = sq[to]!
              if (t) {
                if (t >> 3 !== side) out.push(from | (to << 7))
                break
              }
            }
          }
          break
        }
      }
    }
  }

  private add(out: number[], from: number, to: number, capturesOnly: boolean): void {
    const t = this.sq[to]!
    if (t ? t >> 3 === this.side : capturesOnly) return
    out.push(from | (to << 7))
  }

  private addList(out: number[], from: number, targets: number[], capturesOnly: boolean): void {
    for (const to of targets) this.add(out, from, to, capturesOnly)
  }

  /** Nước hợp lệ (đã lọc tự chiếu). Chậm hơn generate, dùng ở gốc cây và trong test. */
  legalMoves(): number[] {
    const pseudo: number[] = []
    this.generate(pseudo)
    const side = this.side
    return pseudo.filter((m) => {
      const cap = this.makeMove(m)
      const ok = !this.inCheck(side)
      this.unmakeMove(m, cap)
      return ok
    })
  }

  perft(depth: number): number {
    if (depth === 0) return 1
    const moves: number[] = []
    this.generate(moves)
    const side = this.side
    let n = 0
    for (const m of moves) {
      const cap = this.makeMove(m)
      if (!this.inCheck(side)) n += depth === 1 ? 1 : this.perft(depth - 1)
      this.unmakeMove(m, cap)
    }
    return n
  }
}
