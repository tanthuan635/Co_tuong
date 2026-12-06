import { describe, expect, it } from 'vitest'
import { START_FEN, parseFen, uciToMove } from '../../core/fen'
import { isLegalMove, legalMoves, makeMove } from '../../core/rules'
import { getLevel } from '../levels'
import { MATE, searchBestMove, type SearchParams } from './search'

/** Tham số search theo cấp độ. rng = 0 => luôn đi vào nhánh chọn ngẫu nhiên (kiểm tra trường hợp xấu nhất). */
function params(level: number, rng?: () => number): SearchParams {
  const cfg = getLevel(level)
  return { maxDepth: cfg.depth!, timeLimitMs: cfg.timeLimitMs!, randomness: cfg.randomness, rng }
}

const LEVELS = [1, 2, 3]
const alwaysRandom = () => 0
const neverRandom = () => 0.999

/** Sau nước `uci`, đối phương có nước nào ăn được xe của bên vừa đi không. */
function chariotCanBeTaken(fen: string, uci: string): boolean {
  const after = makeMove(parseFen(fen), uciToMove(uci))
  return legalMoves(after).some((m) => {
    const victim = after.board[m.to.row]![m.to.col]
    return victim?.type === 'chariot'
  })
}

describe('Minimax: tìm nước đi', () => {
  it.each(LEVELS)('cấp %i: trả về nước hợp lệ ở thế ban đầu', (level) => {
    const r = searchBestMove(START_FEN, params(level))
    expect(r.move).not.toBeNull()
    expect(isLegalMove(parseFen(START_FEN), uciToMove(r.move!))).toBe(true)
  })

  it('không còn nước đi thì trả về null', () => {
    const r = searchBestMove('3k5/R8/9/9/9/9/9/9/9/4K4 b - - 0 1', params(3))
    expect(r.move).toBeNull()
  })

  it('tôn trọng giới hạn thời gian', () => {
    const r = searchBestMove(START_FEN, { maxDepth: 30, timeLimitMs: 300 })
    expect(r.timeMs).toBeLessThan(600)
    expect(r.depth).toBeGreaterThanOrEqual(1)
    expect(r.move).not.toBeNull()
  })
})

describe('Minimax: chiếu bí 1 nước', () => {
  const cases = [
    // Đỏ: xe a9 khoá hàng 9, xe b1 lên b10
    { fen: '3k5/R8/9/9/9/9/9/9/9/1R3K3 w - - 0 1', best: 'b1b10' },
    // Đen: xe a2 khoá hàng 2, xe b10 xuống b1
    { fen: '1r3k3/9/9/9/9/9/9/9/r8/3K5 b - - 0 1', best: 'b10b1' },
    // Trùng pháo: pháo h5 sang e5 : pháo e5 chiếu qua ngòi là pháo e6; tướng bị hai sĩ chặn
    { fen: '3aka3/9/9/9/4C4/7C1/9/9/9/3K5 w - - 0 1', best: 'h5e5' },
  ]

  for (const level of LEVELS) {
    it.each(cases)(`cấp ${level}: $best`, ({ fen, best }) => {
      const r = searchBestMove(fen, params(level, alwaysRandom))
      expect(r.move).toBe(best)
      expect(r.score).toBeGreaterThan(MATE - 100)
    })
  }
})

describe('Minimax: ăn quân lớn đang bị treo', () => {
  // Mã Đỏ d4 ăn được xe Đen e6 không ai bảo vệ; xe Đỏ a3 cũng ăn được mã Đen b3 nhưng kém hơn.
  // Tốt Đen a7 chặn cột a để Đỏ không có nước chiếu xen vào (chiếu trước rồi ăn xe cũng hợp lý).
  const fen = '4k4/9/9/p8/4r4/9/3N5/Rn7/9/3K5 w - - 0 1'
  it.each(LEVELS)('cấp %i: ăn xe', (level) => {
    const r = searchBestMove(fen, params(level, alwaysRandom))
    expect(r.move).toBe('d4e6')
  })
})

describe('Minimax: không bỏ không xe', () => {
  it.each(LEVELS)('cấp %i: xe bị mã doạ thì phải tránh', (level) => {
    // Mã Đen d7 đang doạ xe Đỏ e5
    const fen = '5k3/9/9/3n5/9/4R4/9/9/9/3K5 w - - 0 1'
    for (const rng of [alwaysRandom, neverRandom]) {
      const r = searchBestMove(fen, params(level, rng))
      expect(chariotCanBeTaken(fen, r.move!)).toBe(false)
    }
  })

  it.each(LEVELS)('cấp %i: không lấy xe ăn tốt có mã bảo vệ', (level) => {
    // Xe Đỏ e3 ăn được tốt e6, nhưng mã Đen d8 sẽ ăn lại xe
    const fen = '5k3/9/3n5/9/4p4/9/9/4R4/9/3K5 w - - 0 1'
    for (const rng of [alwaysRandom, neverRandom]) {
      const r = searchBestMove(fen, params(level, rng))
      expect(r.move).not.toBe('e3e6')
      expect(chariotCanBeTaken(fen, r.move!)).toBe(false)
    }
  })
})
