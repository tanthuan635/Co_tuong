import { describe, expect, it } from 'vitest'
import { START_FEN, parseFen, uciToMove } from '../../core/fen'
import { isLegalMove, legalMoves, makeMove } from '../../core/rules'
import { paramsForLevel } from './params'
import { MATE, searchBestMove, seededRng, type SearchParams } from './search'

/** Cấp 4 không giới hạn độ sâu (2 giây/nước); trong test rút xuống cho nhanh. */
function params(level: number, rng?: () => number): SearchParams {
  return paramsForLevel(level, { rng, ...(level === 4 ? { timeLimitMs: 300 } : {}) })
}

const ALL_LEVELS = [1, 2, 3, 4]
/** Cấp 1 cố tình yếu (không quiescence, ngẫu nhiên rộng) nên không áp các test chiến thuật. */
const STRONG_LEVELS = [2, 3, 4]
const alwaysRandom = () => 0
const neverRandom = () => 0.999

/** Sau nước `uci`, đối phương có nước nào ăn được xe của bên vừa đi không. */
function chariotCanBeTaken(fen: string, uci: string): boolean {
  const after = makeMove(parseFen(fen), uciToMove(uci))
  return legalMoves(after).some((m) => after.board[m.to.row]![m.to.col]?.type === 'chariot')
}

describe('Minimax: tìm nước đi', () => {
  it.each(ALL_LEVELS)('cấp %i: trả về nước hợp lệ ở thế ban đầu', (level) => {
    const r = searchBestMove(START_FEN, params(level))
    expect(r.move).not.toBeNull()
    expect(isLegalMove(parseFen(START_FEN), uciToMove(r.move!))).toBe(true)
  })

  it('không còn nước đi thì trả về null', () => {
    const r = searchBestMove('3k5/R8/9/9/9/9/9/9/9/4K4 b - - 0 1', params(3))
    expect(r.move).toBeNull()
  })

  it('tôn trọng giới hạn thời gian khi không giới hạn độ sâu', () => {
    const r = searchBestMove(START_FEN, paramsForLevel(4, { timeLimitMs: 300 }))
    expect(r.timeMs).toBeLessThan(600)
    expect(r.depth).toBeGreaterThanOrEqual(4)
    expect(r.move).not.toBeNull()
  })
})

describe('Minimax: chiếu bí 1 nước', () => {
  const cases = [
    // Đỏ: xe a9 khoá hàng 9, xe b1 lên b10
    { fen: '3k5/R8/9/9/9/9/9/9/9/1R3K3 w - - 0 1', best: 'b1b10' },
    // Đen: xe a2 khoá hàng 2, xe b10 xuống b1
    { fen: '1r3k3/9/9/9/9/9/9/9/r8/3K5 b - - 0 1', best: 'b10b1' },
    // Trùng pháo: pháo h5 sang e5, chiếu qua ngòi là pháo e6; tướng bị hai sĩ chặn
    { fen: '3aka3/9/9/9/4C4/7C1/9/9/9/3K5 w - - 0 1', best: 'h5e5' },
  ]

  for (const level of ALL_LEVELS) {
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
  it.each(STRONG_LEVELS)('cấp %i: ăn xe', (level) => {
    const r = searchBestMove(fen, params(level, alwaysRandom))
    expect(r.move).toBe('d4e6')
  })
})

describe('Minimax: không bỏ không xe', () => {
  it.each(STRONG_LEVELS)('cấp %i: xe bị mã doạ thì phải tránh', (level) => {
    // Mã Đen d7 đang doạ xe Đỏ e5
    const fen = '5k3/9/9/3n5/9/4R4/9/9/9/3K5 w - - 0 1'
    for (const rng of [alwaysRandom, neverRandom]) {
      const r = searchBestMove(fen, params(level, rng))
      expect(chariotCanBeTaken(fen, r.move!)).toBe(false)
    }
  })

  it.each(STRONG_LEVELS)('cấp %i: không lấy xe ăn tốt có mã bảo vệ', (level) => {
    // Xe Đỏ e3 ăn được tốt e6, nhưng mã Đen d8 sẽ ăn lại xe
    const fen = '5k3/9/3n5/9/4p4/9/9/4R4/9/3K5 w - - 0 1'
    for (const rng of [alwaysRandom, neverRandom]) {
      const r = searchBestMove(fen, params(level, rng))
      expect(r.move).not.toBe('e3e6')
      expect(chariotCanBeTaken(fen, r.move!)).toBe(false)
    }
  })
})

describe('Cấp 1 (Gà): có lúc đi nước không tốt nhất', () => {
  const FENS = [
    START_FEN,
    'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C2C4/9/RNBAKABNR b - - 1 1',
    'r1bakabnr/9/1cn4c1/p1p1p1p1p/9/6P2/P1P1P3P/1C2C1N2/9/RNBAKAB1R b - - 3 3',
    'r1ba1a3/4kn3/2n1b4/pNp1p1p1p/4c4/6P2/P1P2R2P/1CcC5/9/2BAKAB2 w - - 0 1',
    '1cbak4/9/n2a5/2p1p3p/5cp2/2n2N3/6PCP/3AB4/2C6/3A1K1N1 w - - 0 1',
    '2bakab2/9/2n1c1n2/p1p1p3p/6p2/2P6/P3P1P1P/2N1C1N2/9/2BAKAB2 w - - 0 1',
    '3akab2/9/4b4/p3p1p1p/2p6/6P2/P1P1P3P/4B4/4A4/2BAK4 w - - 0 1',
    'r2akab1r/9/2n1b1n2/p1p1p1p1p/9/2P3P2/P3P3P/2N1B1N2/9/R2AKAB1R w - - 0 1',
  ]

  it('với seed cố định, chọn nước khác nước tốt nhất ở ít nhất 2 thế', () => {
    const rng = seededRng(12345)
    let different = 0
    for (const fen of FENS) {
      const best = searchBestMove(fen, paramsForLevel(1, { randomness: 0 })).move
      const played = searchBestMove(fen, paramsForLevel(1, { rng })).move
      expect(isLegalMove(parseFen(fen), uciToMove(played!))).toBe(true)
      if (played !== best) different++
    }
    expect(different).toBeGreaterThanOrEqual(2)
  })

  it('không có quiescence nên hớ quân: lấy xe ăn tốt có mã bảo vệ, còn cấp 2 thì không', () => {
    // Sĩ e9 che tướng để xe ăn tốt không thành nước chiếu (nước chiếu được gia hạn thêm 1 nửa nước)
    const fen = '4k4/4a4/3n5/9/4p4/9/9/4R4/9/3K5 w - - 0 1'
    expect(searchBestMove(fen, paramsForLevel(1, { randomness: 0 })).move).toBe('e3e6')
    expect(searchBestMove(fen, paramsForLevel(2, { randomness: 0 })).move).not.toBe('e3e6')
  })

  it('seededRng cho ra cùng một dãy với cùng seed', () => {
    const a = seededRng(7)
    const b = seededRng(7)
    for (let i = 0; i < 5; i++) expect(a()).toBe(b())
  })
})
