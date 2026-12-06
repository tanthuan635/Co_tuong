import { describe, expect, it } from 'vitest'
import { START_FEN, charToPiece, emptyBoard, moveToUci, parseFen, squareToUci, toFen, uciToMove } from './fen'
import {
  getResult,
  isInCheck,
  isLegalMove,
  legalMoves,
  legalMovesFrom,
  makeMove,
  perft,
  pseudoLegalMovesFrom,
} from './rules'
import type { Color, Position, Square } from './types'

// ---- Helpers ----

/** "e5" -> Square */
function sq(name: string): Square {
  return uciToMove(name + name).from
}

/** Dựng thế cờ từ danh sách { ô UCI: ký tự FEN }, ví dụ { e1: 'K', e10: 'k' }. */
function setup(pieces: Record<string, string>, turn: Color = 'red'): Position {
  const board = emptyBoard()
  for (const [name, ch] of Object.entries(pieces)) {
    const { row, col } = sq(name)
    board[row]![col] = charToPiece(ch)
  }
  return { board, turn, halfmoveClock: 0, fullmoveNumber: 1 }
}

/** Tập ô đích (dạng UCI, đã sắp xếp) của các nước hợp lệ từ ô `from`. */
function targets(pos: Position, from: string): string[] {
  return legalMovesFrom(pos, sq(from))
    .map((m) => squareToUci(m.to))
    .sort()
}

const sorted = (xs: string[]): string[] => [...xs].sort()

// ---- Perft ----

describe('perft từ thế ban đầu', () => {
  const start = parseFen(START_FEN)

  it('có 44 nước hợp lệ ở thế ban đầu', () => {
    expect(legalMoves(start)).toHaveLength(44)
  })

  it('depth 1 = 44', () => {
    expect(perft(start, 1)).toBe(44)
  })

  it('depth 2 = 1920', () => {
    expect(perft(start, 2)).toBe(1920)
  })

  it('depth 3 = 79666', { timeout: 60_000 }, () => {
    expect(perft(start, 3)).toBe(79666)
  })
})

// ---- Từng luật ----

describe('Tướng và Sĩ', () => {
  it('tướng chỉ đi 1 ô ngang/dọc trong cung', () => {
    const pos = setup({ d1: 'K', f10: 'k' })
    // c1 nằm ngoài cung, không đi chéo
    expect(targets(pos, 'd1')).toEqual(sorted(['d2', 'e1']))
  })

  it('sĩ chỉ đi chéo 1 ô trong cung', () => {
    const pos = setup({ e1: 'K', e2: 'A', d10: 'k' })
    expect(targets(pos, 'e2')).toEqual(sorted(['d1', 'f1', 'd3', 'f3']))
    const pos2 = setup({ e1: 'K', d3: 'A', d10: 'k' })
    // c4 ngoài cung
    expect(targets(pos2, 'd3')).toEqual(['e2'])
  })
})

describe('Mã', () => {
  it('đi đủ 8 hướng khi không bị cản', () => {
    const pos = setup({ e1: 'K', d10: 'k', e5: 'N' })
    expect(targets(pos, 'e5')).toEqual(sorted(['d7', 'f7', 'd3', 'f3', 'c6', 'c4', 'g6', 'g4']))
  })

  it('bị cản chân bởi quân đứng liền kề theo hướng đi thẳng', () => {
    // Quân ở e6 cản 2 nước d7, f7; tốt Đen d6 không phải ô chân nên không ảnh hưởng
    const pos = setup({ e1: 'K', d10: 'k', e5: 'N', e6: 'P', d6: 'p' })
    expect(targets(pos, 'e5')).toEqual(sorted(['d3', 'f3', 'c6', 'c4', 'g6', 'g4']))
  })

  it('cản chân áp dụng cho cả quân địch, và ở thế ban đầu mã chỉ có 2 nước', () => {
    const start = parseFen(START_FEN)
    expect(targets(start, 'b1')).toEqual(sorted(['a3', 'c3']))
    const pos = setup({ e1: 'K', d10: 'k', e5: 'N', f5: 'r' })
    // f5 cản g6, g4
    expect(targets(pos, 'e5')).not.toContain('g6')
    expect(targets(pos, 'e5')).not.toContain('g4')
  })
})

describe('Tượng', () => {
  it('đi chéo 2 ô, không được qua sông', () => {
    const pos = setup({ e1: 'K', d10: 'k', c5: 'B' })
    // a7, e7 nằm bên kia sông
    expect(targets(pos, 'c5')).toEqual(sorted(['a3', 'e3']))
  })

  it('bị cản khi có quân ở mắt tượng', () => {
    const pos = setup({ e1: 'K', d10: 'k', c5: 'B', d4: 'P' })
    expect(targets(pos, 'c5')).toEqual(['a3'])
  })

  it('tượng Đen cũng không qua sông', () => {
    const pos = setup({ e1: 'K', d10: 'k', g6: 'b' }, 'black')
    expect(targets(pos, 'g6')).toEqual(sorted(['e8', 'i8']))
  })
})

describe('Xe', () => {
  it('đi thẳng tới khi gặp quân, ăn được quân địch, không ăn quân mình', () => {
    const pos = setup({ e1: 'K', d10: 'k', a1: 'R', a4: 'P', c1: 'n' })
    expect(targets(pos, 'a1')).toEqual(sorted(['a2', 'a3', 'b1', 'c1']))
  })
})

describe('Pháo', () => {
  it('ở thế ban đầu: ăn được mã qua ngòi, không ăn trực tiếp pháo đối diện', () => {
    const start = parseFen(START_FEN)
    const t = targets(start, 'b3')
    expect(t).toContain('b10') // nhảy qua ngòi b8 ăn mã
    expect(t).not.toContain('b8') // không có ngòi, không ăn được
    expect(t).not.toContain('b9') // không được đi tới ô trống sau ngòi
    expect(t).toHaveLength(12)
  })

  it('phải nhảy qua đúng 1 quân khi ăn', () => {
    // Cột a: pháo a5, quân mình a6 (ngòi), tốt Đen a7, xe Đen a8
    const pos = setup({ e1: 'K', d10: 'k', a5: 'C', a6: 'P', a7: 'p', a8: 'r' })
    const t = targets(pos, 'a5')
    expect(t).toContain('a7') // đúng 1 ngòi
    expect(t).not.toContain('a8') // 2 ngòi -> không được
    expect(t).not.toContain('a6')
    expect(t).toHaveLength(1 + 4 + 8) // a7 + a4..a1 + b5..i5
  })

  it('không ăn quân mình sau ngòi', () => {
    const pos = setup({ e1: 'K', d10: 'k', a5: 'C', a6: 'p', a7: 'P' })
    expect(targets(pos, 'a5')).not.toContain('a7')
    expect(targets(pos, 'a5')).not.toContain('a6')
  })
})

describe('Tốt', () => {
  it('chưa qua sông chỉ đi thẳng 1 ô', () => {
    const pos = setup({ e1: 'K', d10: 'k', e4: 'P' })
    expect(targets(pos, 'e4')).toEqual(['e5'])
  })

  it('qua sông thì đi thẳng hoặc ngang, không lùi', () => {
    const pos = setup({ e1: 'K', d10: 'k', e6: 'P' })
    expect(targets(pos, 'e6')).toEqual(sorted(['e7', 'd6', 'f6']))
  })

  it('tới hàng cuối thì chỉ còn đi ngang', () => {
    const pos = setup({ e1: 'K', f9: 'k', b10: 'P' })
    expect(targets(pos, 'b10')).toEqual(sorted(['a10', 'c10']))
  })

  it('tốt Đen đi xuống, qua sông mới được đi ngang', () => {
    const before = setup({ e1: 'K', d10: 'k', c7: 'p' }, 'black')
    expect(targets(before, 'c7')).toEqual(['c6'])
    const after = setup({ e1: 'K', d10: 'k', c5: 'p' }, 'black')
    expect(targets(after, 'c5')).toEqual(sorted(['c4', 'b5', 'd5']))
  })
})

describe('Lộ mặt tướng', () => {
  it('hai tướng đối mặt trên cùng cột được tính là chiếu', () => {
    const pos = setup({ e1: 'K', e10: 'k' })
    expect(isInCheck(pos, 'red')).toBe(true)
    expect(isInCheck(pos, 'black')).toBe(true)
  })

  it('có quân ở giữa thì không tính', () => {
    const pos = setup({ e1: 'K', e10: 'k', e5: 'p' })
    expect(isInCheck(pos, 'red')).toBe(false)
  })

  it('tướng không được đi vào cột lộ mặt', () => {
    const pos = setup({ d1: 'K', e10: 'k' })
    expect(targets(pos, 'd1')).toEqual(['d2'])
  })

  it('quân đứng giữa hai tướng không được rời cột', () => {
    const pos = setup({ e1: 'K', e10: 'k', e5: 'N' })
    expect(pseudoLegalMovesFrom(pos, sq('e5')).length).toBeGreaterThan(0)
    expect(targets(pos, 'e5')).toEqual([])
  })
})

describe('Tự chiếu tướng mình', () => {
  it('quân bị ghim chỉ được đi trên đường ghim', () => {
    const pos = setup({ e1: 'K', e2: 'R', e9: 'r', d10: 'k' })
    const t = targets(pos, 'e2')
    expect(t).toEqual(sorted(['e3', 'e4', 'e5', 'e6', 'e7', 'e8', 'e9']))
  })

  it('tướng không được đi vào ô bị khống chế', () => {
    // Xe Đen d9 khống chế d1; sang f1 thì lộ mặt với tướng f10
    const pos = setup({ e1: 'K', d9: 'r', f10: 'k' })
    expect(targets(pos, 'e1')).toEqual(['e2'])
  })

  it('đang bị chiếu thì chỉ được đi các nước giải chiếu', () => {
    const pos = setup({ e1: 'K', a1: 'R', e8: 'r', d10: 'k', h3: 'C' })
    expect(isInCheck(pos, 'red')).toBe(true)
    for (const m of legalMoves(pos)) {
      expect(isInCheck(makeMove(pos, m), 'red')).toBe(false)
    }
    // Xe a1 không giải được chiếu (không chặn được cột e) -> không có nước nào của xe trừ khi chặn
    const uci = legalMoves(pos).map(moveToUci)
    expect(uci).toContain('h3e3') // pháo chặn
    expect(uci).not.toContain('a1a2')
  })
})

describe('Phát hiện chiếu', () => {
  it('mã chiếu, và không chiếu khi bị cản chân', () => {
    expect(isInCheck(setup({ e1: 'K', f3: 'n', d10: 'k' }), 'red')).toBe(true)
    expect(isInCheck(setup({ e1: 'K', f3: 'n', f2: 'A', d10: 'k' }), 'red')).toBe(false)
  })

  it('pháo chiếu khi có đúng 1 ngòi', () => {
    expect(isInCheck(setup({ e1: 'K', e3: 'P', e7: 'c', d10: 'k' }), 'red')).toBe(true)
    expect(isInCheck(setup({ e1: 'K', e7: 'c', d10: 'k' }), 'red')).toBe(false)
    expect(isInCheck(setup({ e1: 'K', e2: 'A', e3: 'P', e7: 'c', d10: 'k' }), 'red')).toBe(false)
  })

  it('tốt chiếu từ phía trước hoặc ngang, không chiếu từ phía sau', () => {
    expect(isInCheck(setup({ e2: 'K', e3: 'p', d10: 'k' }), 'red')).toBe(true)
    expect(isInCheck(setup({ e2: 'K', d2: 'p', d10: 'k' }), 'red')).toBe(true)
    expect(isInCheck(setup({ e2: 'K', e1: 'p', d10: 'k' }), 'red')).toBe(false)
  })
})

// ---- Kết thúc ván ----

describe('Kết thúc ván', () => {
  it('thế ban đầu đang diễn ra', () => {
    expect(getResult(parseFen(START_FEN))).toEqual({ status: 'ongoing' })
  })

  it('chiếu bí: hai xe', () => {
    // Xe b10 chiếu theo hàng 10, xe a9 khoá hàng 9
    const pos = setup({ f1: 'K', b10: 'R', a9: 'R', d10: 'k' }, 'black')
    expect(isInCheck(pos, 'black')).toBe(true)
    expect(legalMoves(pos)).toHaveLength(0)
    expect(getResult(pos)).toEqual({ status: 'checkmate', winner: 'red' })
  })

  it('chiếu bí: trùng pháo, tướng bị sĩ của mình chặn đường', () => {
    // Pháo sau e5 chiếu qua ngòi là pháo trước e6. Tướng lên e9 vẫn bị chiếu;
    // sĩ lên e9 thì pháo trước lại có ngòi.
    const pos = setup({ d1: 'K', e5: 'C', e6: 'C', e10: 'k', d10: 'a', f10: 'a' }, 'black')
    expect(isInCheck(pos, 'black')).toBe(true)
    expect(legalMoves(pos)).toHaveLength(0)
    expect(getResult(pos)).toEqual({ status: 'checkmate', winner: 'red' })
  })

  it('hết nước đi mà không bị chiếu vẫn là thua', () => {
    // Tướng Đen d10: sang e10 thì lộ mặt tướng, xuống d9 thì bị xe a9 ăn
    const pos = setup({ e1: 'K', a9: 'R', d10: 'k' }, 'black')
    expect(isInCheck(pos, 'black')).toBe(false)
    expect(legalMoves(pos)).toHaveLength(0)
    expect(getResult(pos)).toEqual({ status: 'stalemate', winner: 'red' })
  })

  it('hoà khi đủ số nửa nước không ăn quân', () => {
    const pos = { ...parseFen(START_FEN), halfmoveClock: 100 }
    expect(getResult(pos)).toEqual({ status: 'draw', reason: 'fifty-move' })
  })
})

// ---- makeMove ----

describe('makeMove', () => {
  it('không sửa Position đầu vào', () => {
    const pos = parseFen(START_FEN)
    const before = toFen(pos)
    makeMove(pos, uciToMove('h3e3'))
    expect(toFen(pos)).toBe(before)
  })

  it('đổi lượt và cập nhật bộ đếm', () => {
    let pos = parseFen(START_FEN)
    pos = makeMove(pos, uciToMove('h3e3'))
    expect(pos.turn).toBe('black')
    expect(pos.halfmoveClock).toBe(1)
    expect(pos.fullmoveNumber).toBe(1)
    // Pháo Đen b8 nhảy qua ngòi b3 ăn mã b1 -> reset halfmoveClock
    const capture = uciToMove('b8b1')
    expect(isLegalMove(pos, capture)).toBe(true)
    pos = makeMove(pos, capture)
    expect(pos.turn).toBe('red')
    expect(pos.halfmoveClock).toBe(0)
    expect(pos.fullmoveNumber).toBe(2)
    expect(toFen(pos)).toBe('rnbakabnr/9/7c1/p1p1p1p1p/9/9/P1P1P1P1P/1C2C4/9/RcBAKABNR w - - 0 2')
  })

  it('isLegalMove khớp với legalMoves', () => {
    const pos = parseFen(START_FEN)
    expect(isLegalMove(pos, uciToMove('h3e3'))).toBe(true)
    expect(isLegalMove(pos, uciToMove('b1d2'))).toBe(false) // cản chân bởi tượng c1
    expect(isLegalMove(pos, uciToMove('h8e8'))).toBe(false) // không phải lượt Đen
  })
})
