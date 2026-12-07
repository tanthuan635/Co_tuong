import { describe, expect, it } from 'vitest'
import { START_FEN, moveToUci, parseFen, toFen, uciToMove } from '../../core/fen'
import { isLegalMove, legalMoves, makeMove } from '../../core/rules'
import type { Position } from '../../core/types'
import { MATE, boardFromGame, searchBestMove, type SearchParams } from './search'

const PARAMS: SearchParams = { maxDepth: 4, timeLimitMs: 5000, randomness: 0 }

const reverse = (uci: string): string => {
  const m = /^([a-i]\d+)([a-i]\d+)$/.exec(uci)!
  return m[2]! + m[1]!
}
const isCapture = (pos: Position, uci: string): boolean => {
  const { to } = uciToMove(uci)
  return !!pos.board[to.row]![to.col]
}

describe('EngineBoard.isRepetition', () => {
  it('nhận ra thế cờ lặp lại sau khi hai bên đi qua đi lại', () => {
    const shuffle = ['b1c3', 'b10c8', 'c3b1', 'c8b10']
    expect(boardFromGame({ startFen: START_FEN, moves: shuffle.slice(0, 3) }).isRepetition()).toBe(false)
    expect(boardFromGame({ startFen: START_FEN, moves: shuffle }).isRepetition()).toBe(true)
  })

  it('nước ăn quân cắt đứt lịch sử (thế trước đó không thể lặp lại)', () => {
    // Pháo ăn mã rồi đi qua đi lại: thế hiện tại chỉ so với các thế sau nước ăn
    const moves = ['h3h10', 'i10h10', 'b1c3', 'b10c8', 'c3b1', 'c8b10']
    expect(boardFromGame({ startFen: START_FEN, moves }).isRepetition()).toBe(true)
    expect(boardFromGame({ startFen: START_FEN, moves: moves.slice(0, 2) }).isRepetition()).toBe(false)
  })
})

describe('Minimax tránh hoà do lặp nước khi đang có lợi thế', () => {
  // Đỏ có hai xe, Đen chỉ còn mã + sĩ tượng (Đỏ hơn khoảng 450 điểm), chưa chiếu bí được trong tầm nhìn
  const F = '1nbakab2/9/9/9/9/9/9/9/9/R2K4R w - - 0 1'

  it('đi nước khác thay vì quay lại thế cờ đã có trong lịch sử', () => {
    const start = parseFen(F)
    const noHistory = searchBestMove(F, PARAMS)
    const best = noHistory.move!
    expect(noHistory.score).toBeGreaterThan(300)
    expect(isCapture(start, best)).toBe(false)

    // Dựng lịch sử: Đỏ đi `best`, Đen đi một nước m, Đỏ đi ngược lại, Đen đi ngược lại => quay về F.
    // Lúc này nếu Đỏ lại đi `best` thì thế sau đó đã xuất hiện trong ván (lặp lại).
    const p1 = makeMove(start, uciToMove(best))
    const m = legalMoves(p1)
      .map(moveToUci)
      .find((u) => {
        if (isCapture(p1, u)) return false
        const p2 = makeMove(p1, uciToMove(u))
        if (!isLegalMove(p2, uciToMove(reverse(best)))) return false
        const p3 = makeMove(p2, uciToMove(reverse(best)))
        return isLegalMove(p3, uciToMove(reverse(u)))
      })
    expect(m).toBeDefined()
    const moves = [best, m!, reverse(best), reverse(m!)]

    // Kiểm tra lịch sử thật sự đưa về đúng thế F
    let pos = start
    for (const u of moves) pos = makeMove(pos, uciToMove(u))
    expect(toFen(pos).split(' ')[0]).toBe(F.split(' ')[0])

    const withHistory = searchBestMove({ startFen: F, moves }, PARAMS)
    expect(withHistory.move).not.toBe(best)
    expect(withHistory.score).toBeGreaterThan(300)
  })

  it('bên đang thua thì sẵn sàng đi lặp để cầu hoà', () => {
    // Cùng thế cờ nhưng nhìn từ phía Đen: Đen thua nặng, nước quay lại thế cũ được chấm 0 (hoà)
    const moves = ['a1a2', 'b10c8', 'a2a1']
    const game = { startFen: F, moves }
    const r = searchBestMove(game, PARAMS)
    // c8b10 đưa về đúng thế ban đầu sau nước của Đỏ => hoà, tốt hơn mọi nước khác của bên đang thua
    expect(r.move).toBe('c8b10')
    expect(Math.abs(r.score)).toBe(0)
  })
})

describe('Minimax áp luật chiếu mãi', () => {
  // Đỏ chỉ còn xe (kém Đen một mã), có thể chiếu qua lại h10/h9. Lịch sử: đã chiếu mãi 2 vòng,
  // nếu Đỏ chiếu tiếp h9h10 thì thế cờ lặp lại lần 3 và Đỏ thua do chiếu mãi.
  const F = '4k4/9/n8/9/8r/9/9/9/7R1/3K5 w - - 0 1'
  const history = ['h2h10', 'e10e9', 'h10h9', 'e9e10', 'h9h10', 'e10e9', 'h10h9', 'e9e10']

  it('EngineBoard nhận ra ai đang chiếu mãi', () => {
    const b = boardFromGame({ startFen: F, moves: [...history, 'h9h10'] })
    const rep = b.repetitionIndex()
    expect(rep).toBeGreaterThanOrEqual(0)
    // Bên đang đi (Đen) thắng vì Đỏ chiếu ở mọi nước trong chu kỳ
    expect(b.perpetualOutcome(rep)).toBe(1)
    const quiet = boardFromGame({ startFen: START_FEN, moves: ['b1c3', 'b10c8', 'c3b1', 'c8b10'] })
    expect(quiet.perpetualOutcome(quiet.repetitionIndex())).toBe(0)
  })

  it('không chiếu lặp lại để rồi bị xử thua, dù đang kém quân', () => {
    // Kiểm tra lịch sử hợp lệ
    let pos = parseFen(F)
    for (const u of history) {
      expect(isLegalMove(pos, uciToMove(u))).toBe(true)
      pos = makeMove(pos, uciToMove(u))
    }
    const r = searchBestMove({ startFen: F, moves: history }, PARAMS)
    expect(r.move).not.toBe('h9h10')
    expect(r.score).toBeGreaterThan(-MATE + 100) // không phải nước thua do chiếu mãi
  })
})
