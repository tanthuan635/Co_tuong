import { describe, expect, it } from 'vitest'
import { START_FEN, parseFen, uciToMove } from './fen'
import { createGame, playMove } from './game'
import { abbreviateVietnamese, fileNumber, moveToVietnamese, movesToVietnamese } from './notation'

const start = parseFen(START_FEN)
const v = (fen: string, uci: string) => moveToVietnamese(parseFen(fen), uciToMove(uci))
const vs = (uci: string) => moveToVietnamese(start, uciToMove(uci))
const BLACK_START = START_FEN.replace(' w ', ' b ')

describe('Số cột', () => {
  it('đếm từ bên phải của mỗi người chơi', () => {
    expect(fileNumber('red', 8)).toBe(1) // cột i
    expect(fileNumber('red', 0)).toBe(9) // cột a
    expect(fileNumber('black', 0)).toBe(1) // cột a, bên phải của Đen
    expect(fileNumber('black', 8)).toBe(9)
    expect(fileNumber('red', 4)).toBe(5)
    expect(fileNumber('black', 4)).toBe(5)
  })
})

describe('Nước khai cuộc của Đỏ', () => {
  it.each([
    ['h3e3', 'Pháo 2 bình 5'],
    ['b3e3', 'Pháo 8 bình 5'],
    ['b1c3', 'Mã 8 tiến 7'],
    ['h1g3', 'Mã 2 tiến 3'],
    ['i1i2', 'Xe 1 tiến 1'],
    ['a1a2', 'Xe 9 tiến 1'],
    ['g1e3', 'Tượng 3 tiến 5'],
    ['c1e3', 'Tượng 7 tiến 5'],
    ['f1e2', 'Sĩ 4 tiến 5'],
    ['d1e2', 'Sĩ 6 tiến 5'],
    ['e1e2', 'Tướng 5 tiến 1'],
    ['c4c5', 'Tốt 7 tiến 1'],
    ['e4e5', 'Tốt 5 tiến 1'],
    ['h3h10', 'Pháo 2 tiến 7'],
  ])('%s => %s', (uci, expected) => {
    expect(vs(uci)).toBe(expected)
  })
})

describe('Nước khai cuộc của Đen', () => {
  it.each([
    ['h8e8', 'Pháo 8 bình 5'],
    ['b8e8', 'Pháo 2 bình 5'],
    ['h10g8', 'Mã 8 tiến 7'],
    ['b10c8', 'Mã 2 tiến 3'],
    ['a10a9', 'Xe 1 tiến 1'],
    ['i10i9', 'Xe 9 tiến 1'],
    ['c10e8', 'Tượng 3 tiến 5'],
    ['d10e9', 'Sĩ 4 tiến 5'],
    ['g7g6', 'Tốt 7 tiến 1'],
  ])('%s => %s', (uci, expected) => {
    expect(moveToVietnamese(parseFen(BLACK_START), uciToMove(uci))).toBe(expected)
  })
})

describe('Thoái và bình', () => {
  it('xe thoái theo số bước', () => {
    expect(v('4k4/9/9/9/9/9/9/8R/9/3K5 w - - 0 1', 'i3i1')).toBe('Xe 1 thoái 2')
    // Xe Đen thoái là đi lên (hàng giảm)
    expect(v('4k4/9/9/9/r8/9/9/9/9/3K5 b - - 0 1', 'a6a9')).toBe('Xe 1 thoái 3')
  })

  it('xe bình theo cột đích', () => {
    expect(v('4k4/9/9/9/9/9/9/8R/9/3K5 w - - 0 1', 'i3c3')).toBe('Xe 1 bình 7')
    expect(v('4k4/9/9/9/r8/9/9/9/9/3K5 b - - 0 1', 'a6d6')).toBe('Xe 1 bình 4')
  })

  it('mã và sĩ thoái theo cột đích', () => {
    expect(v('4k4/9/9/9/9/9/2N6/9/9/3K5 w - - 0 1', 'c4b2')).toBe('Mã 7 thoái 8')
    expect(v('4k4/9/9/9/9/9/9/9/4A4/3K5 w - - 0 1', 'e2f1')).toBe('Sĩ 5 thoái 4')
    expect(v('4k4/9/9/9/9/9/9/4B4/9/3K5 w - - 0 1', 'e3g1')).toBe('Tượng 5 thoái 3')
  })

  it('tướng bình, tốt qua sông bình', () => {
    expect(v('4k4/9/9/9/9/9/9/9/4K4/9 w - - 0 1', 'e2d2')).toBe('Tướng 5 bình 6')
    expect(v('4k4/9/9/9/2P6/9/9/9/9/3K5 w - - 0 1', 'c6d6')).toBe('Tốt 7 bình 6')
    expect(v('4k4/9/9/9/9/6p2/9/9/9/3K5 b - - 0 1', 'g5f5')).toBe('Tốt 7 bình 6')
  })
})

describe('Hai quân cùng loại cùng cột: trước / sau', () => {
  it('pháo Đỏ: quân gần đối phương hơn là "trước"', () => {
    const fen = '4k4/9/9/9/4C4/9/9/4C4/9/3K5 w - - 0 1' // pháo e6 (trước) và e3 (sau)
    expect(v(fen, 'e6d6')).toBe('Pháo trước bình 6')
    expect(v(fen, 'e3d3')).toBe('Pháo sau bình 6')
    expect(v(fen, 'e3e4')).toBe('Pháo sau tiến 1')
  })

  it('xe Đen: "trước" là quân có hàng lớn hơn (gần phía Đỏ)', () => {
    const fen = '4k4/r8/9/9/9/r8/9/9/9/3K5 b - - 0 1' // xe a9 (sau) và a5 (trước)
    expect(v(fen, 'a5a3')).toBe('Xe trước tiến 2')
    expect(v(fen, 'a9b9')).toBe('Xe sau bình 2')
  })

  it('mã cùng cột', () => {
    const fen = '4k4/9/9/9/9/2N6/9/2N6/9/3K5 w - - 0 1' // mã c5 (trước) và c3 (sau)
    expect(v(fen, 'c3d5')).toBe('Mã sau tiến 6')
    expect(v(fen, 'c5b7')).toBe('Mã trước tiến 8')
  })

  it('ba tốt cùng cột: trước / giữa / sau', () => {
    const fen = '4k4/9/2P6/2P6/2P6/9/9/9/9/3K5 w - - 0 1' // tốt c8, c7, c6
    expect(v(fen, 'c8d8')).toBe('Tốt trước bình 6')
    expect(v(fen, 'c7d7')).toBe('Tốt giữa bình 6')
    expect(v(fen, 'c6d6')).toBe('Tốt sau bình 6')
  })

  it('quân khác loại cùng cột không gây nhầm lẫn', () => {
    // Xe và pháo cùng cột b
    expect(vs('b3b5')).toBe('Pháo 8 tiến 2')
  })
})

describe('Cả ván', () => {
  it('chuyển danh sách nước của một ván', () => {
    let g = createGame()
    for (const u of ['h3e3', 'h10g8', 'h1g3', 'i10h10', 'i1h1', 'h8i8']) g = playMove(g, uciToMove(u))
    expect(movesToVietnamese(g.positions, g.moves)).toEqual([
      'Pháo 2 bình 5',
      'Mã 8 tiến 7',
      'Mã 2 tiến 3',
      'Xe 9 bình 8',
      'Xe 1 bình 2',
      'Pháo 8 bình 9',
    ])
  })
})

describe('Ký hiệu viết tắt', () => {
  it('rút gọn tên quân, trước/sau và hành động', () => {
    const ab = abbreviateVietnamese
    expect(ab('Pháo 2 bình 5')).toBe('P2-5')
    expect(ab('Mã 8 tiến 7')).toBe('M8.7')
    expect(ab('Xe 1 thoái 2')).toBe('X1/2')
    expect(ab('Xe trước tiến 2')).toBe('Xt.2')
    expect(ab('Tốt giữa bình 4')).toBe('Bg-4')
    expect(ab('Tốt 3 tiến 1')).toBe('B3.1')
    expect(ab('Tướng 5 thoái 1')).toBe('Tg5/1')
    expect(ab('Sĩ 4 tiến 5')).toBe('S4.5')
    expect(ab('Tượng 3 tiến 5')).toBe('T3.5')
  })
  it('chuỗi lạ thì giữ nguyên', () => {
    const ab = abbreviateVietnamese
    expect(ab('…')).toBe('…')
  })
  it('rút gọn được mọi nước của một ván thật', () => {
    const g = ['h3e3', 'h10g8', 'h1g3', 'i10h10', 'i1h1', 'b10c8']
    let game = createGame()
    const out: string[] = []
    for (const u of g) {
      const pos = game.positions[game.positions.length - 1]!
      const move = uciToMove(u)
      out.push(moveToVietnamese(pos, move))
      game = playMove(game, move)
    }
    for (const s of out) expect(abbreviateVietnamese(s)).toMatch(/^(Tg|S|T|M|X|P|B)([1-9]|t|s|g)[./-][1-9]$/)
  })
})
