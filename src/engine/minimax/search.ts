// Tìm nước đi: negamax + alpha-beta (PVS), iterative deepening, bảng hoán vị (TT),
// sắp xếp nước (TT move -> ăn quân MVV-LVA -> killer -> history), null-move pruning,
// gia hạn khi bị chiếu và quiescence search cho các nước ăn quân.
// Dừng khi đạt độ sâu tối đa hoặc hết thời gian (dùng kết quả của lần lặp gần nhất).
//
// Code thuần TS, không phụ thuộc DOM/Worker, nên test trực tiếp được trong Vitest.

import type { GameRequest } from '../types'
import { EngineBoard, encodeMove, moveFrom, moveTo, type Side } from './board'
import { PIECE_VALUE } from './eval'

export const MATE = 30000
const MATE_BOUND = MATE - 1000
const INF = 32000
const MAX_PLY = 64
/** Độ sâu tối đa khi không giới hạn độ sâu (chỉ giới hạn thời gian). */
export const UNLIMITED_DEPTH = 48

export interface SearchParams {
  maxDepth: number
  /** Giới hạn thời gian (ms). Độ sâu 1 luôn được tìm xong để có nước đi. */
  timeLimitMs: number
  /** 0..1: xác suất chọn ngẫu nhiên trong nhóm nước tốt nhất (cho cấp thấp). */
  randomness?: number
  /** Khi chọn ngẫu nhiên: các nước kém nước tốt nhất không quá chừng này điểm đều có thể được chọn. */
  randomMargin?: number
  /** Bật quiescence search (mặc định true). Tắt đi thì máy không thấy nước ăn lại => hay hớ quân. */
  quiescence?: boolean
  /** Bật điểm tàn cuộc mop-up (mặc định true). */
  mopUp?: boolean
  /** Nguồn ngẫu nhiên, mặc định Math.random (test có thể truyền vào để cố định). */
  rng?: () => number
}

export interface SearchResult {
  /** Nước đi dạng UCI, null nếu không còn nước hợp lệ. */
  move: string | null
  /** Điểm theo góc nhìn bên đi (centipawn; |score| > 29000 là thấy chiếu bí). */
  score: number
  /** Độ sâu đã tìm xong. */
  depth: number
  nodes: number
  timeMs: number
}

// ---- Bảng hoán vị (dùng chung giữa các lần search trong cùng worker) ----

const TT_BITS = 20
const TT_SIZE = 1 << TT_BITS
const TT_MASK = TT_SIZE - 1
const ttKey = new Int32Array(TT_SIZE)
const ttMove = new Int32Array(TT_SIZE)
const ttScore = new Int16Array(TT_SIZE)
const ttDepth = new Int8Array(TT_SIZE)
const ttFlag = new Uint8Array(TT_SIZE) // 0 trống, 1 exact, 2 lower (>= beta), 3 upper (<= alpha)
const EXACT = 1
const LOWER = 2
const UPPER = 3

export function clearTT(): void {
  ttFlag.fill(0)
}

// ---- Chuyển đổi UCI ----

const FILES = 'abcdefghi'
export const sqToUci = (s: number): string => `${FILES[s % 9]}${10 - ((s / 9) | 0)}`
export const moveToUciStr = (m: number): string => sqToUci(moveFrom(m)) + sqToUci(moveTo(m))

/** "h3e3" -> nước đi mã hoá của EngineBoard. */
export function uciToEngineMove(uci: string): number {
  const m = /^([a-i])(10|[1-9])([a-i])(10|[1-9])$/.exec(uci.trim())
  if (!m) throw new Error(`Nước đi UCI không hợp lệ: "${uci}"`)
  const sq = (file: string, rank: string) => (10 - Number(rank)) * 9 + FILES.indexOf(file)
  return encodeMove(sq(m[1]!, m[2]!), sq(m[3]!, m[4]!))
}

/** Dựng bàn cờ từ thế bắt đầu + các nước đã đi (lịch sử hash được ghi lại để phát hiện lặp nước). */
export function boardFromGame(game: GameRequest): EngineBoard {
  const b = EngineBoard.fromFen(game.startFen)
  b.markCheck(b.inCheck())
  for (const uci of game.moves) {
    const m = uciToEngineMove(uci)
    if (!b.sq[moveFrom(m)]) throw new Error(`Không có quân để đi "${uci}"`)
    b.makeMove(m)
    b.markCheck(b.inCheck())
  }
  return b
}

class Stopped extends Error {}

class Searcher {
  nodes = 0
  /** Thời điểm phải dừng (performance.now()). */
  deadline: number
  private readonly killers = new Int32Array(MAX_PLY * 2)
  private readonly history = new Int32Array(90 * 90)
  /** Nước tốt nhất ở gốc trong lần lặp hiện tại. */
  rootBest = 0

  constructor(
    private readonly b: EngineBoard,
    timeLimitMs: number,
    private readonly useQuiescence = true,
  ) {
    this.deadline = performance.now() + timeLimitMs
  }

  private checkTime(): void {
    if ((this.nodes & 2047) === 0 && performance.now() > this.deadline) throw new Stopped()
  }

  /** Điểm sắp xếp nước đi (cao trước). */
  private scoreMoves(moves: number[], scores: number[], ttBest: number, ply: number): void {
    const sq = this.b.sq
    const k1 = this.killers[ply * 2]!
    const k2 = this.killers[ply * 2 + 1]!
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i]!
      const from = m & 127
      const to = m >> 7
      const victim = sq[to]!
      if (m === ttBest) scores[i] = 10_000_000
      else if (victim) scores[i] = 1_000_000 + PIECE_VALUE[victim & 7]! * 100 - PIECE_VALUE[sq[from]! & 7]!
      else if (m === k1) scores[i] = 900_000
      else if (m === k2) scores[i] = 800_000
      else scores[i] = this.history[from * 90 + to]!
    }
  }

  /** Đưa nước có điểm cao nhất trong [i, n) lên vị trí i (selection sort từng bước). */
  private pickNext(moves: number[], scores: number[], i: number): number {
    let best = i
    for (let j = i + 1; j < moves.length; j++) if (scores[j]! > scores[best]!) best = j
    if (best !== i) {
      const tm = moves[i]!
      moves[i] = moves[best]!
      moves[best] = tm
      const ts = scores[i]!
      scores[i] = scores[best]!
      scores[best] = ts
    }
    return moves[i]!
  }

  negamax(depth: number, alpha: number, beta: number, ply: number, allowNull: boolean): number {
    const b = this.b
    this.checkTime()

    const side = b.side
    const inCheck = b.inCheck(side)
    b.markCheck(inCheck)

    // Lặp lại thế cờ cũ (trong ván hoặc trong cây search): bên chiếu ở mọi nước trong chu kỳ
    // thì thua (chiếu mãi), còn lại coi như hoà. Nhờ vậy khi đang hơn máy không đi lặp để bị
    // xử hoà, và không bao giờ chiếu mãi để rồi bị xử thua.
    if (ply > 0) {
      const rep = b.repetitionIndex()
      if (rep >= 0) {
        const outcome = b.perpetualOutcome(rep)
        return outcome === 0 ? 0 : outcome > 0 ? MATE - ply : -MATE + ply
      }
    }
    if (inCheck && ply < MAX_PLY - 1) depth++ // gia hạn khi bị chiếu
    if (depth <= 0 || ply >= MAX_PLY - 1) return this.useQuiescence ? this.quiesce(alpha, beta, ply) : b.evaluate()
    this.nodes++

    // Bảng hoán vị
    const idx = b.hashLo & TT_MASK
    let ttBest = 0
    if (ttFlag[idx] && ttKey[idx] === (b.hashHi | 0)) {
      ttBest = ttMove[idx]!
      if (ply > 0 && ttDepth[idx]! >= depth) {
        let s = ttScore[idx]!
        if (s > MATE_BOUND) s -= ply
        else if (s < -MATE_BOUND) s += ply
        const f = ttFlag[idx]
        if (f === EXACT || (f === LOWER && s >= beta) || (f === UPPER && s <= alpha)) return s
      }
    }

    const pvNode = beta - alpha > 1

    // Null-move pruning
    if (allowNull && !pvNode && !inCheck && depth >= 3 && ply > 0 && Math.abs(beta) < MATE_BOUND && b.hasMajorPieces(side)) {
      b.makeNull()
      let s: number
      try {
        s = -this.negamax(depth - 3, -beta, -beta + 1, ply + 1, false)
      } finally {
        b.unmakeNull()
        b.markCheck(inCheck) // nút con của nước bỏ lượt ghi đè cùng ô lịch sử
      }
      if (s >= beta) return beta
    }

    const moves: number[] = []
    b.generate(moves)
    const scores = new Array<number>(moves.length)
    this.scoreMoves(moves, scores, ttBest, ply)

    const alphaOrig = alpha
    let best = -INF
    let bestMove = 0
    let legal = 0

    for (let i = 0; i < moves.length; i++) {
      const m = this.pickNext(moves, scores, i)
      const cap = b.makeMove(m)
      if (b.inCheck(side)) {
        b.unmakeMove(m, cap)
        continue
      }
      legal++
      let s: number
      try {
        if (legal === 1) {
          s = -this.negamax(depth - 1, -beta, -alpha, ply + 1, true)
        } else {
          // PVS: thử cửa sổ hẹp, nếu vượt alpha thì tìm lại đầy đủ
          s = -this.negamax(depth - 1, -alpha - 1, -alpha, ply + 1, true)
          if (s > alpha && s < beta) s = -this.negamax(depth - 1, -beta, -alpha, ply + 1, true)
        }
      } finally {
        b.unmakeMove(m, cap)
      }

      if (s > best) {
        best = s
        bestMove = m
        if (ply === 0) this.rootBest = m
      }
      if (s > alpha) {
        alpha = s
        if (alpha >= beta) {
          if (!cap) {
            if (this.killers[ply * 2] !== m) {
              this.killers[ply * 2 + 1] = this.killers[ply * 2]!
              this.killers[ply * 2] = m
            }
            this.history[(m & 127) * 90 + (m >> 7)]! += depth * depth
          }
          break
        }
      }
    }

    // Cờ tướng: hết nước đi (dù bị chiếu hay không) là thua
    if (legal === 0) return -MATE + ply

    // Lưu TT (điểm chiếu bí lưu theo khoảng cách từ nút hiện tại)
    let stored = best
    if (stored > MATE_BOUND) stored += ply
    else if (stored < -MATE_BOUND) stored -= ply
    ttKey[idx] = b.hashHi | 0
    ttMove[idx] = bestMove
    ttScore[idx] = stored
    ttDepth[idx] = depth
    ttFlag[idx] = best >= beta ? LOWER : best <= alphaOrig ? UPPER : EXACT

    return best
  }

  quiesce(alpha: number, beta: number, ply: number): number {
    const b = this.b
    this.nodes++
    this.checkTime()

    const side = b.side
    const inCheck = b.inCheck(side)
    b.markCheck(inCheck)
    if (ply >= MAX_PLY - 1) return b.evaluate()

    if (!inCheck) {
      const standPat = b.evaluate()
      if (standPat >= beta) return standPat
      if (standPat > alpha) alpha = standPat
    }

    // Bị chiếu: xét mọi nước (giải chiếu); không bị chiếu: chỉ xét nước ăn quân
    const moves: number[] = []
    b.generate(moves, !inCheck)
    const scores = new Array<number>(moves.length)
    this.scoreMoves(moves, scores, 0, ply)

    let legal = 0
    let best = inCheck ? -INF : alpha
    for (let i = 0; i < moves.length; i++) {
      const m = this.pickNext(moves, scores, i)
      const cap = b.makeMove(m)
      if (b.inCheck(side)) {
        b.unmakeMove(m, cap)
        continue
      }
      legal++
      let s: number
      try {
        s = -this.quiesce(-beta, -alpha, ply + 1)
      } finally {
        b.unmakeMove(m, cap)
      }
      if (s > best) best = s
      if (s > alpha) {
        alpha = s
        if (alpha >= beta) break
      }
    }
    if (inCheck && legal === 0) return -MATE + ply
    return best
  }
}

/** Tìm nước đi tốt nhất. Nhận FEN, hoặc thế bắt đầu + các nước đã đi (để tránh lặp nước). */
export function searchBestMove(game: string | GameRequest, params: SearchParams): SearchResult {
  const t0 = performance.now()
  const b = boardFromGame(typeof game === 'string' ? { startFen: game, moves: [] } : game)
  b.mopUp = params.mopUp ?? true
  const rootMoves = b.legalMoves()
  const done = (move: number, score: number, depth: number, nodes: number): SearchResult => ({
    move: move ? moveToUciStr(move) : null,
    score,
    depth,
    nodes,
    timeMs: performance.now() - t0,
  })

  if (rootMoves.length === 0) return done(0, -MATE, 0, 0)
  if (rootMoves.length === 1) return done(rootMoves[0]!, 0, 0, 0)

  // Độ sâu 1 không bị giới hạn thời gian để luôn có nước đi hợp lệ
  const useQ = params.quiescence ?? true
  const searcher = new Searcher(b, Number.POSITIVE_INFINITY, useQ)
  let bestMove = rootMoves[0]!
  let bestScore = -INF
  let completed = 0

  for (let depth = 1; depth <= params.maxDepth; depth++) {
    if (depth === 2) searcher.deadline = t0 + params.timeLimitMs // từ độ sâu 2 mới áp giới hạn thời gian
    searcher.rootBest = 0
    try {
      const score = searcher.negamax(depth, -INF, INF, 0, false)
      bestMove = searcher.rootBest || bestMove
      bestScore = score
      completed = depth
      if (Math.abs(score) > MATE_BOUND) break // đã thấy chiếu bí, không cần tìm sâu hơn
    } catch (e) {
      if (!(e instanceof Stopped)) throw e
      // Hết giờ giữa chừng: nước tốt nhất tìm được trong lần lặp dở dang vẫn dùng được,
      // vì nước của lần lặp trước luôn được xét đầu tiên (TT move).
      if (searcher.rootBest) bestMove = searcher.rootBest
      break
    }
  }
  const nodes = searcher.nodes

  // Cấp thấp: thỉnh thoảng chọn ngẫu nhiên trong nhóm nước gần tốt nhất
  const randomness = params.randomness ?? 0
  const rng = params.rng ?? Math.random
  if (randomness > 0 && completed > 0 && rng() < randomness && Math.abs(bestScore) < MATE_BOUND) {
    const picked = pickRandomGoodMove(b, rootMoves, completed, rng, params.randomMargin ?? DEFAULT_RANDOM_MARGIN, useQ)
    if (picked) bestMove = picked
  }

  return done(bestMove, bestScore, completed, nodes)
}

const DEFAULT_RANDOM_MARGIN = 150

/** Chấm điểm mọi nước ở gốc (cửa sổ đầy đủ) rồi chọn ngẫu nhiên đều trong nhóm kém nước tốt nhất không quá margin. */
function pickRandomGoodMove(
  b: EngineBoard,
  rootMoves: number[],
  depth: number,
  rng: () => number,
  margin: number,
  useQuiescence: boolean,
): number | null {
  const s = new Searcher(b, Number.POSITIVE_INFINITY, useQuiescence)
  const side: Side = b.side
  const scored: { m: number; score: number }[] = []
  for (const m of rootMoves) {
    const cap = b.makeMove(m)
    if (!b.inCheck(side)) scored.push({ m, score: -s.negamax(depth - 1, -INF, INF, 1, false) })
    b.unmakeMove(m, cap)
  }
  scored.sort((a, c) => c.score - a.score)
  const top = scored[0]
  if (!top) return null
  const pool = scored.filter((x) => x.score >= top.score - margin)
  return pool[Math.floor(rng() * pool.length)]?.m ?? top.m
}

/** PRNG có seed (mulberry32), dùng để test chọn nước ngẫu nhiên ổn định. */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
