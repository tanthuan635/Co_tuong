import { describe, expect, it } from 'vitest'
import { START_FEN, toFen, uciToMove } from './fen'
import {
  createGame,
  currentPosition,
  gameResult,
  lastMove,
  playMove,
  positionKey,
  repetitionCount,
  undo,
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
