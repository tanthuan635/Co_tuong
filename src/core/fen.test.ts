import { describe, expect, it } from 'vitest'
import { START_FEN, moveToUci, parseFen, toFen, uciToMove } from './fen'

describe('FEN', () => {
  it('parse thế cờ ban đầu', () => {
    const pos = parseFen(START_FEN)
    expect(pos.turn).toBe('red')
    expect(pos.board[0]![4]).toEqual({ type: 'king', color: 'black' })
    expect(pos.board[9]![4]).toEqual({ type: 'king', color: 'red' })
    expect(pos.board[7]![1]).toEqual({ type: 'cannon', color: 'red' })
    expect(pos.board[3]![0]).toEqual({ type: 'pawn', color: 'black' })
    expect(pos.board[4]![4]).toBeNull()
  })

  it('parse rồi xuất lại ra đúng FEN cũ', () => {
    expect(toFen(parseFen(START_FEN))).toBe(START_FEN)
  })

  it('báo lỗi với FEN sai', () => {
    expect(() => parseFen('rnbakabnr/9 w')).toThrow()
    expect(() => parseFen(START_FEN.replace('RNBAKABNR', 'RNBAKABN'))).toThrow()
  })
})

describe('UCI', () => {
  it('chuyển qua lại giữa nước đi và UCI', () => {
    // Pháo đầu: pháo Đỏ cột h (col 7, row 7) sang cột e
    const m = uciToMove('h3e3')
    expect(m).toEqual({ from: { row: 7, col: 7 }, to: { row: 7, col: 4 } })
    expect(moveToUci(m)).toBe('h3e3')
  })

  it('xử lý hàng 10', () => {
    const m = uciToMove('a10a9')
    expect(m.from).toEqual({ row: 0, col: 0 })
    expect(moveToUci(m)).toBe('a10a9')
  })
})
