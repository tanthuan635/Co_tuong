import { afterEach, describe, expect, it } from 'vitest'
import { uciToMove } from './core/fen'
import { createGame, playMove, type Game } from './core/game'
import {
  MAX_LEVEL,
  PROGRESS_STORAGE_KEY,
  clampLevel,
  isQualifyingWin,
  outcomeOfWin,
  loadProgress,
  parseProgress,
  sanitizeUnlocked,
  saveProgress,
  unlockAfterWin,
} from './progress'

const play = (game: Game, ...ucis: string[]) => ucis.reduce((g, u) => playMove(g, uciToMove(u)), game)

// Hai ván thật từ thế ban đầu (sinh bằng minimax: một bên đi tốt nhất, bên kia đi tệ nhất)
const RED_MATES = ['b1c3','a10a9','b3b10','a9h9','h3h9','b8b1','a1b1','h8b8','b1b8','i10i8','b8i8','g10e8','i8e8','f10e9','h9i9','h10f9','e8e9','e10f10','i1i3','f9h10','i3f3','h10f9','f3f9']
const BLACK_MATES = ['a1a2','b8b1','a2h2','h8h2','e1e2','b1d1','b3b2','d1g1','e2e3','g1i1','f1e2','h2b2','h3h2','b2h2','e2d1','i1d1','e3d3','b10c8','c1a3','a10b10','h1f2','b10b3']

describe('sanitizeUnlocked / parseProgress', () => {
  it('chỉ chấp nhận số nguyên 1–5', () => {
    expect(sanitizeUnlocked(1)).toBe(1)
    expect(sanitizeUnlocked(5)).toBe(5)
    expect(sanitizeUnlocked(3)).toBe(3)
    for (const bad of [0, 6, -1, 2.5, '3', null, undefined, NaN, {}]) expect(sanitizeUnlocked(bad)).toBe(1)
  })

  it('đọc JSON đã lưu, dữ liệu hỏng thì về cấp 1', () => {
    expect(parseProgress(null)).toEqual({ maxUnlockedLevel: 1 })
    expect(parseProgress('{"maxUnlockedLevel":4}')).toEqual({ maxUnlockedLevel: 4 })
    expect(parseProgress('{"maxUnlockedLevel":9}')).toEqual({ maxUnlockedLevel: 1 })
    expect(parseProgress('không phải json')).toEqual({ maxUnlockedLevel: 1 })
    expect(parseProgress('5')).toEqual({ maxUnlockedLevel: 1 })
  })
})

describe('unlockAfterWin', () => {
  it('thắng đúng cấp cao nhất đã mở thì mở cấp kế tiếp', () => {
    expect(unlockAfterWin(1, 1)).toBe(2)
    expect(unlockAfterWin(4, 4)).toBe(5)
  })
  it('không vượt quá cấp 5', () => {
    expect(unlockAfterWin(5, 5)).toBe(MAX_LEVEL)
  })
  it('thắng cấp thấp hơn thì không đổi', () => {
    expect(unlockAfterWin(3, 1)).toBe(3)
    expect(unlockAfterWin(3, 2)).toBe(3)
  })
})

describe('outcomeOfWin', () => {
  it('mở cấp mới khi thắng cấp cao nhất đã mở', () => {
    expect(outcomeOfWin(1, 1)).toEqual({ maxUnlocked: 2, unlocked: 2, champion: false })
    expect(outcomeOfWin(4, 4)).toEqual({ maxUnlocked: 5, unlocked: 5, champion: false })
  })
  it('thắng cấp thấp hơn: không mở gì, không chúc mừng', () => {
    expect(outcomeOfWin(3, 2)).toEqual({ maxUnlocked: 3, unlocked: null, champion: false })
    expect(outcomeOfWin(5, 4)).toEqual({ maxUnlocked: 5, unlocked: null, champion: false })
  })
  it('đã mở hết, thắng cấp 5 thì chúc mừng riêng', () => {
    expect(outcomeOfWin(5, 5)).toEqual({ maxUnlocked: 5, unlocked: null, champion: true })
  })
})

describe('clampLevel', () => {
  it('cấp chưa mở lùi về cấp cao nhất đã mở; hai người luôn mở', () => {
    expect(clampLevel(5, 2)).toBe(2)
    expect(clampLevel(2, 2)).toBe(2)
    expect(clampLevel(1, 3)).toBe(1)
    expect(clampLevel(0, 1)).toBe(0)
  })
})

describe('isQualifyingWin', () => {
  const redWon = play(createGame(), ...RED_MATES)
  const blackWon = play(createGame(), ...BLACK_MATES)

  it('người chơi thắng máy (chiếu bí) từ thế ban đầu thì được tính', () => {
    expect(isQualifyingWin(redWon, 1, 'red')).toBe(true)
    expect(isQualifyingWin(blackWon, 3, 'black')).toBe(true)
  })

  it('người chơi thua thì không tính', () => {
    expect(isQualifyingWin(redWon, 1, 'black')).toBe(false)
    expect(isQualifyingWin(blackWon, 1, 'red')).toBe(false)
  })

  it('chế độ hai người không tính', () => {
    expect(isQualifyingWin(redWon, 0, 'red')).toBe(false)
  })

  it('ván chưa kết thúc không tính', () => {
    expect(isQualifyingWin(play(createGame(), ...RED_MATES.slice(0, -1)), 1, 'red')).toBe(false)
  })

  it('ván load từ FEN không tính, kể cả khi thắng', () => {
    // Đỏ chiếu bí 1 nước từ thế FEN
    const fromFen = play(createGame('3k5/R8/9/9/9/9/9/9/9/1R3K3 w - - 0 1'), 'b1b10')
    expect(isQualifyingWin(fromFen, 1, 'red')).toBe(false)
    // Đen thua do chiếu mãi, nhưng ván bắt đầu từ FEN
    const perpetual = play(
      createGame('4k4/9/9/9/9/9/9/9/7R1/3K5 w - - 0 1'),
      'h2h10', 'e10e9', 'h10h9', 'e9e10', 'h9h10', 'e10e9', 'h10h9', 'e9e10', 'h9h10',
    )
    expect(isQualifyingWin(perpetual, 1, 'black')).toBe(false)
  })

  it('có dùng undo vẫn tính (chỉ xét ván cuối cùng)', () => {
    // Đi lạc rồi undo, sau đó đi đúng chuỗi thắng: Game sau undo giống hệt ván đi thẳng
    let g = play(createGame(), 'h3e3', 'h10g8')
    g = { positions: g.positions.slice(0, 1), moves: [] }
    expect(isQualifyingWin(play(g, ...RED_MATES), 1, 'red')).toBe(true)
  })
})

describe('lưu / đọc localStorage', () => {
  const store = new Map<string, string>()
  const fake = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  }
  afterEach(() => {
    store.clear()
    delete (globalThis as { localStorage?: unknown }).localStorage
  })

  it('mặc định cấp 1, lưu rồi đọc lại đúng', () => {
    ;(globalThis as { localStorage?: unknown }).localStorage = fake
    expect(loadProgress()).toEqual({ maxUnlockedLevel: 1 })
    saveProgress({ maxUnlockedLevel: 3 })
    expect(store.get(PROGRESS_STORAGE_KEY)).toBe('{"maxUnlockedLevel":3}')
    expect(loadProgress()).toEqual({ maxUnlockedLevel: 3 })
  })

  it('localStorage ném lỗi thì không vỡ, coi như cấp 1', () => {
    ;(globalThis as { localStorage?: unknown }).localStorage = {
      getItem: () => {
        throw new Error('bị chặn')
      },
      setItem: () => {
        throw new Error('hết chỗ')
      },
    }
    expect(loadProgress()).toEqual({ maxUnlockedLevel: 1 })
    expect(() => saveProgress({ maxUnlockedLevel: 2 })).not.toThrow()
  })

  it('không có localStorage (Node) thì vẫn chạy', () => {
    expect(loadProgress()).toEqual({ maxUnlockedLevel: 1 })
  })
})
