import { describe, expect, it } from 'vitest'
import { START_FEN, toFen, uciToMove } from './fen'
import {
  capturedBy,
  createGame,
  currentPosition,
  gameResult,
  lastMove,
  perpetualChecker,
  playMove,
  positionKey,
  repetitionCount,
  undo,
  undoPlies,
  type Game,
} from './game'

function play(game: Game, ...ucis: string[]): Game {
  return ucis.reduce((g, u) => playMove(g, uciToMove(u)), game)
}

describe('Game', () => {
  it('bắt đầu từ thế ban đầu, chưa có nước nào', () => {
    const g = createGame()
    expect(toFen(currentPosition(g))).toBe(START_FEN)
    expect(lastMove(g)).toBeNull()
    expect(gameResult(g)).toEqual({ status: 'ongoing' })
  })

  it('lưu lịch sử nước đi và thế cờ', () => {
    const g = play(createGame(), 'h3e3', 'h10g8')
    expect(g.moves).toHaveLength(2)
    expect(g.positions).toHaveLength(3)
    expect(lastMove(g)).toEqual(uciToMove('h10g8'))
    expect(currentPosition(g).turn).toBe('red')
  })

  it('không sửa Game cũ', () => {
    const g0 = createGame()
    play(g0, 'h3e3')
    expect(g0.moves).toHaveLength(0)
    expect(g0.positions).toHaveLength(1)
  })

  it('từ chối nước không hợp lệ', () => {
    expect(() => playMove(createGame(), uciToMove('b1d2'))).toThrow()
    expect(() => playMove(createGame(), uciToMove('h8e8'))).toThrow() // sai lượt
  })

  it('undo trả về đúng thế trước đó, không lùi quá thế ban đầu', () => {
    const g1 = play(createGame(), 'h3e3')
    const g2 = play(g1, 'h10g8')
    expect(toFen(currentPosition(undo(g2)))).toBe(toFen(currentPosition(g1)))
    expect(toFen(currentPosition(undo(g2, 2)))).toBe(START_FEN)
    expect(undo(g2, 10).moves).toHaveLength(0)
    expect(undo(createGame())).toEqual(createGame())
  })
})

describe('Hoà do lặp lại thế cờ', () => {
  const cycle = ['b1c3', 'b10c8', 'c3b1', 'c8b10']

  it('thế ban đầu lặp lại 2 lần thì chưa hoà', () => {
    const g = play(createGame(), ...cycle)
    expect(repetitionCount(g)).toBe(2)
    expect(gameResult(g)).toEqual({ status: 'ongoing' })
  })

  it('lặp lại 3 lần thì hoà và không đi tiếp được', () => {
    const g = play(createGame(), ...cycle, ...cycle)
    expect(repetitionCount(g)).toBe(3)
    expect(gameResult(g)).toEqual({ status: 'draw', reason: 'repetition' })
    expect(() => play(g, 'h3e3')).toThrow()
  })

  it('undo sau khi hoà thì ván tiếp tục', () => {
    const g = undo(play(createGame(), ...cycle, ...cycle))
    expect(gameResult(g)).toEqual({ status: 'ongoing' })
  })

  it('cùng vị trí quân nhưng khác bên đi thì không tính là cùng thế cờ', () => {
    const placement = START_FEN.split(' ')[0]
    const red = currentPosition(createGame(`${placement} w - - 0 1`))
    const black = currentPosition(createGame(`${placement} b - - 0 1`))
    expect(positionKey(red)).not.toBe(positionKey(black))
  })

  it('bộ đếm nước khác nhau vẫn tính là cùng thế cờ', () => {
    const placement = START_FEN.split(' ')[0]
    const a = currentPosition(createGame(`${placement} w - - 0 1`))
    const b = currentPosition(createGame(`${placement} w - - 7 12`))
    expect(positionKey(a)).toBe(positionKey(b))
  })
})

describe('Kết thúc ván qua Game', () => {
  it('chiếu bí được nhận ra và chặn nước tiếp theo', () => {
    // Đỏ: xe a9 khoá hàng 9; xe b1 lên b10 chiếu bí
    const g = createGame('3k5/R8/9/9/9/9/9/9/9/1R3K3 w - - 0 1')
    const mated = play(g, 'b1b10')
    expect(gameResult(mated)).toEqual({ status: 'checkmate', winner: 'red' })
    expect(() => play(mated, 'd10e10')).toThrow()
  })
})

describe('Chiếu mãi', () => {
  // Xe Đỏ chiếu tướng Đen theo hàng 10 rồi hàng 9, tướng Đen chạy qua lại e10 <-> e9
  const RED_CHECKS = '4k4/9/9/9/9/9/9/9/7R1/3K5 w - - 0 1'
  const perpetual = ['h2h10', 'e10e9', 'h10h9', 'e9e10', 'h9h10', 'e10e9', 'h10h9', 'e9e10', 'h9h10']

  it('bên chiếu ở mọi nước trong chu kỳ lặp thì thua', () => {
    const g = play(createGame(RED_CHECKS), ...perpetual)
    expect(repetitionCount(g)).toBe(3)
    expect(perpetualChecker(g)).toBe('red')
    expect(gameResult(g)).toEqual({ status: 'perpetual-check', winner: 'black' })
  })

  it('chưa lặp đủ 3 lần thì ván vẫn tiếp tục', () => {
    const g = play(createGame(RED_CHECKS), ...perpetual.slice(0, 8))
    expect(gameResult(g)).toEqual({ status: 'ongoing' })
  })

  it('có ít nhất một nước không chiếu trong chu kỳ thì chỉ hoà', () => {
    // h10h8 không chiếu (tướng ở e9, xe ở hàng 8)
    const moves = ['h2h10', 'e10e9', 'h10h8', 'e9e10', 'h8h10', 'e10e9', 'h10h8', 'e9e10', 'h8h10']
    const g = play(createGame(RED_CHECKS), ...moves)
    expect(repetitionCount(g)).toBe(3)
    expect(perpetualChecker(g)).toBeNull()
    expect(gameResult(g)).toEqual({ status: 'draw', reason: 'repetition' })
  })

  it('Đen chiếu mãi thì Đỏ thắng', () => {
    const fen = '3k5/7r1/9/9/9/9/9/9/9/4K4 b - - 0 1'
    const moves = ['h9h1', 'e1e2', 'h1h2', 'e2e1', 'h2h1', 'e1e2', 'h1h2', 'e2e1', 'h2h1']
    const g = play(createGame(fen), ...moves)
    expect(gameResult(g)).toEqual({ status: 'perpetual-check', winner: 'red' })
  })

  it('lặp nước không có chiếu vẫn là hoà', () => {
    const cycle = ['b1c3', 'b10c8', 'c3b1', 'c8b10']
    const g = play(createGame(), ...cycle, ...cycle)
    expect(perpetualChecker(g)).toBeNull()
    expect(gameResult(g)).toEqual({ status: 'draw', reason: 'repetition' })
  })
})

describe('capturedBy', () => {
  it('chưa ăn quân nào', () => {
    expect(capturedBy(createGame(), 'red')).toEqual([])
  })

  it('liệt kê quân bị ăn theo giá trị giảm dần', () => {
    // Pháo Đỏ ăn mã b10, xe Đen ăn lại pháo; rồi pháo Đỏ còn lại ăn tốt e7
    const g = play(createGame(), 'b3b10', 'a10b10', 'h3e3', 'h10g8', 'e3e7')
    expect(capturedBy(g, 'red')).toEqual(['horse', 'pawn'])
    expect(capturedBy(g, 'black')).toEqual(['cannon'])
  })
})

describe('Đi lại (undoPlies)', () => {
  const play = (ucis: string[], fen?: string) => ucis.reduce((g, u) => playMove(g, uciToMove(u)), createGame(fen))
  /** Ván Đỏ chiếu bí Đen (cùng chuỗi với progress.test.ts). */
  const RED_MATES = ['b1c3','a10a9','b3b10','a9h9','h3h9','b8b1','a1b1','h8b8','b1b8','i10i8','b8i8','g10e8','i8e8','f10e9','h9i9','h10f9','e8e9','e10f10','i1i3','f9h10','i3f3','h10f9','f3f9']

  it('chưa có nước nào: không đi lại được', () => {
    expect(undoPlies(createGame(), 'red')).toBe(0)
    expect(undoPlies(createGame(), null)).toBe(0)
  })

  it('hai người chơi: lùi 1 nửa nước', () => {
    expect(undoPlies(play(['h3e3']), null)).toBe(1)
    expect(undoPlies(play(['h3e3', 'h10g8']), null)).toBe(1)
  })

  describe('đánh với máy, cầm Đỏ', () => {
    it('máy đã trả lời: lùi 2 nửa nước về lượt mình', () => {
      const g = play(['h3e3', 'h10g8'])
      expect(undoPlies(g, 'red')).toBe(2)
      const back = undo(g, undoPlies(g, 'red'))
      expect(back.moves).toHaveLength(0)
      expect(currentPosition(back).turn).toBe('red')
      expect(toFen(currentPosition(back))).toBe(START_FEN)
    })
    it('máy chưa đi (mình vừa đi): lùi 1 nửa nước', () => {
      const g = play(['h3e3', 'h10g8', 'b1c3'])
      expect(undoPlies(g, 'red')).toBe(1)
      expect(currentPosition(undo(g, 1)).turn).toBe('red')
    })
  })

  describe('đánh với máy, cầm Đen', () => {
    it('máy mới đi nước đầu: khoá (0)', () => {
      expect(undoPlies(play(['h3e3']), 'black')).toBe(0)
    })
    it('máy đã trả lời nước của mình: lùi 2 nửa nước, vẫn giữ nước đầu của máy', () => {
      const g = play(['h3e3', 'h10g8', 'b1c3'])
      expect(undoPlies(g, 'black')).toBe(2)
      const back = undo(g, 2)
      expect(back.moves).toHaveLength(1)
      expect(currentPosition(back).turn).toBe('black')
    })
    it('mình vừa đi, máy chưa trả lời: lùi 1', () => {
      expect(undoPlies(play(['h3e3', 'h10g8']), 'black')).toBe(1)
    })
  })

  it('sau khi thắng vẫn đi lại được: ván tiếp tục, nước vừa đi và trạng thái chiếu cập nhật', () => {
    const won = play(RED_MATES)
    expect(gameResult(won).status).toBe('checkmate')
    const k = undoPlies(won, 'red')
    expect(k).toBe(1)
    const back = undo(won, k)
    expect(gameResult(back).status).toBe('ongoing')
    expect(currentPosition(back).turn).toBe('red')
    expect(lastMove(back)).toEqual(uciToMove(RED_MATES[RED_MATES.length - 2]!))
    expect(back.positions).toHaveLength(RED_MATES.length)
  })

  it('đi lại cập nhật đúng lịch sử lặp nước', () => {
    // Xe hai bên đi qua đi lại: thế ban đầu lặp lại
    const loop = ['a1a2', 'a10a9', 'a2a1', 'a9a10']
    const g = play([...loop, ...loop])
    expect(repetitionCount(g)).toBe(3)
    expect(gameResult(g).status).toBe('draw')
    const back = undo(g, undoPlies(g, null))
    expect(repetitionCount(back)).toBeLessThan(3)
    expect(gameResult(back).status).toBe('ongoing')
    // Đi lại đúng nước đó thì lại hoà như cũ
    expect(gameResult(playMove(back, uciToMove('a9a10'))).status).toBe('draw')
  })
})
