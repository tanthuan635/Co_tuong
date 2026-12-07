import { describe, expect, it } from 'vitest'
import { moveToUci, uciToMove } from '../../core/fen'
import { createGame, gameResult, playMove } from '../../core/game'
import { EngineBoard } from './board'
import { mopUpBonus } from './eval'
import { paramsForLevel } from './params'
import { clearTT, searchBestMove } from './search'

/** Cho cấp 4 (rút thời gian xuống cho test nhanh) tự đánh cả hai bên từ thế `fen`. */
function playOut(fen: string, maxPlies: number, timeLimitMs = 250) {
  let g = createGame(fen)
  while (g.moves.length < maxPlies) {
    const r = gameResult(g)
    if (r.status !== 'ongoing') return { result: r, plies: g.moves.length }
    clearTT()
    const m = searchBestMove({ startFen: fen, moves: g.moves.map(moveToUci) }, paramsForLevel(4, { timeLimitMs })).move!
    g = playMove(g, uciToMove(m))
  }
  return { result: gameResult(g), plies: g.moves.length }
}

const bonusOf = (fen: string) => {
  const b = EngineBoard.fromFen(fen)
  return mopUpBonus(b.sq, b.material, b.kingSq)
}

describe('Mop-up eval', () => {
  it('bằng 0 khi chưa phải tàn cuộc chênh lệch', () => {
    expect(bonusOf('rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1')).toBe(0)
    // Đen còn nhiều quân (xe) thì không tính
    expect(bonusOf('4k4/9/9/9/r8/2P6/9/9/8R/3K5 w - - 0 1')).toBe(0)
  })

  it('có lợi cho bên mạnh, tăng khi tướng địch bị đẩy ra xa trung tâm cung', () => {
    const center = bonusOf('9/4k4/9/9/9/2P6/9/9/8R/3K5 w - - 0 1')
    const corner = bonusOf('3k5/9/9/9/9/2P6/9/9/8R/3K5 w - - 0 1')
    expect(center).toBeGreaterThan(0)
    expect(corner).toBeGreaterThan(center)
    // Đối xứng: Đen mạnh thì điểm âm (góc nhìn Đỏ)
    expect(bonusOf('5k3/9/8r/9/9/9/2p6/9/4K4/9 b - - 0 1')).toBeLessThan(0)
  })

  it('tăng khi quân mình áp sát tướng địch', () => {
    const far = bonusOf('4k4/9/9/9/9/9/9/9/8R/3K5 w - - 0 1')
    const near = bonusOf('4k4/9/8R/9/9/9/9/9/9/3K5 w - - 0 1')
    expect(near).toBeGreaterThan(far)
  })
})

describe('Cấp 4 thắng được tàn cuộc', () => {
  it('xe + tốt vs tướng đơn: chiếu bí (hoặc vây hết nước) trong vòng 40 nửa nước', { timeout: 60_000 }, () => {
    const { result, plies } = playOut('4k4/9/9/9/2P6/9/9/9/8R/3K5 w - - 0 1', 40)
    expect(['checkmate', 'stalemate']).toContain(result.status)
    expect('winner' in result && result.winner).toBe('red')
    expect(plies).toBeLessThanOrEqual(40)
  })

  it('xe + mã vs tướng đủ sĩ tượng: thắng trong vòng 80 nửa nước, không hoà 50 nước', { timeout: 120_000 }, () => {
    const { result, plies } = playOut('2bakab2/9/9/9/9/9/9/2N6/9/R2K5 w - - 0 1', 80)
    expect('winner' in result && result.winner).toBe('red')
    expect(plies).toBeLessThanOrEqual(80)
  })
})
