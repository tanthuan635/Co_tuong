import { describe, expect, it } from 'vitest'
import { START_FEN, parseFen, toFen } from '../../core/fen'
import { legalMoves, perft } from '../../core/rules'
import { EngineBoard, moveFrom, moveTo } from './board'

// Các thế cờ giữa ván để so khớp với core/rules.ts (bao gồm chiếu, ghim, lộ mặt tướng).
const MIDGAME_FENS = [
  'r1ba1a3/4kn3/2n1b4/pNp1p1p1p/4c4/6P2/P1P2R2P/1CcC5/9/2BAKAB2 w - - 0 1',
  '1cbak4/9/n2a5/2p1p3p/5cp2/2n2N3/6PCP/3AB4/2C6/3A1K1N1 w - - 0 1',
  '3k5/4a4/4ba3/9/2b6/9/9/4B4/4A4/3AK4 w - - 0 1',
  '4k4/9/4b4/9/9/9/9/9/4R4/4K4 b - - 0 1',
  '3ak4/4a4/9/9/4c4/9/9/4R4/9/4K4 w - - 0 1',
]

describe('EngineBoard perft', () => {
  const start = () => EngineBoard.fromFen(START_FEN)

  it('depth 1 = 44', () => expect(start().perft(1)).toBe(44))
  it('depth 2 = 1920', () => expect(start().perft(2)).toBe(1920))
  it('depth 3 = 79666', () => expect(start().perft(3)).toBe(79666))

  it('depth 4 = 3290240 (ghi lại thời gian)', { timeout: 120_000 }, () => {
    const b = start()
    const t0 = performance.now()
    const n = b.perft(4)
    const ms = performance.now() - t0
    console.log(`[perft] EngineBoard depth 4 = ${n} trong ${ms.toFixed(0)} ms`)
    expect(n).toBe(3290240)
  })

  it.each(MIDGAME_FENS)('khớp core/rules.ts tới depth 3: %s', (fen) => {
    const pos = parseFen(fen)
    const b = EngineBoard.fromFen(fen)
    for (let d = 1; d <= 3; d++) expect(b.perft(d)).toBe(perft(pos, d))
  })

  it('tập nước đi hợp lệ khớp từng nước với core', () => {
    for (const fen of [START_FEN, ...MIDGAME_FENS]) {
      const b = EngineBoard.fromFen(fen)
      const toUci = (from: number, to: number) => `${from}-${to}`
      const mine = b
        .legalMoves()
        .map((m) => toUci(moveFrom(m), moveTo(m)))
        .sort()
      const core = legalMoves(parseFen(fen))
        .map((m) => toUci(m.from.row * 9 + m.from.col, m.to.row * 9 + m.to.col))
        .sort()
      expect(mine).toEqual(core)
    }
  })
})

describe('EngineBoard make/unmake', () => {
  it('unmake khôi phục đúng bàn cờ, hash và điểm sau cả cây depth 3', () => {
    const fen = MIDGAME_FENS[0]!
    const b = EngineBoard.fromFen(fen)
    const snapshot = () => [Array.from(b.sq).join(','), b.side, b.hashLo, b.hashHi, b.psq, b.kingSq[0], b.kingSq[1]]
    const before = snapshot()
    b.perft(3)
    expect(snapshot()).toEqual(before)
  })

  it('hash và điểm cập nhật dần khớp với tính lại từ đầu', () => {
    const b = EngineBoard.fromFen(START_FEN)
    const pos = parseFen(START_FEN)
    // Đi vài nước, rồi so với bàn cờ dựng lại từ FEN tương ứng
    const moves = b.legalMoves().slice(0, 3)
    let core = pos
    for (const m of moves.slice(0, 1)) {
      b.makeMove(m)
      core = {
        ...core,
        board: core.board.map((r) => r.slice()),
        turn: 'black',
      }
      const fr = moveFrom(m)
      const to = moveTo(m)
      core.board[(to / 9) | 0]![to % 9] = core.board[(fr / 9) | 0]![fr % 9]!
      core.board[(fr / 9) | 0]![fr % 9] = null
    }
    const fresh = EngineBoard.fromFen(toFen(core))
    expect([b.hashLo, b.hashHi, b.psq]).toEqual([fresh.hashLo, fresh.hashHi, fresh.psq])
  })

  it('thế ban đầu cân bằng điểm', () => {
    expect(EngineBoard.fromFen(START_FEN).psq).toBe(0)
  })
})
