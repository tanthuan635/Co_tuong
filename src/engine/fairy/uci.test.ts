import { describe, expect, it } from 'vitest'
import { START_FEN } from '../../core/fen'
import { engineThreads } from './support'
import { parseBestMove, parseInfo, searchCommands, setupCommands } from './uci'

describe('Fairy-Stockfish UCI', () => {
  it('cấu hình: xiangqi, tắt NNUE, số luồng, hash 32 MB', () => {
    expect(setupCommands(3)).toEqual([
      'setoption name UCI_Variant value xiangqi',
      'setoption name Use NNUE value false',
      'setoption name Threads value 3',
      'setoption name Hash value 32',
    ])
  })

  it('lệnh tìm nước gồm skill, position fen ... moves ..., go movetime', () => {
    expect(searchCommands({ startFen: START_FEN, moves: ['h3e3', 'h10g8'] }, 20, 2000)).toEqual([
      'setoption name Skill Level value 20',
      `position fen ${START_FEN} moves h3e3 h10g8`,
      'go movetime 2000',
    ])
    expect(searchCommands({ startFen: START_FEN, moves: [] }, 5, 500)[1]).toBe(`position fen ${START_FEN}`)
  })

  it('đọc bestmove', () => {
    expect(parseBestMove('bestmove b10c8 ponder h1g3')).toBe('b10c8')
    expect(parseBestMove('bestmove (none)')).toBe('(none)')
    expect(parseBestMove('info depth 3')).toBeNull()
  })

  it('đọc độ sâu và điểm từ dòng info', () => {
    const a = parseInfo('info depth 12 seldepth 14 multipv 1 score cp -35 nodes 179330 nps 1 time 815 pv b10c8', null, 0)
    expect(a).toMatchObject({ depth: 12, score: -35, nodes: 179330 })
    const b = parseInfo('info depth 5 score mate 3 nodes 10 pv a1a2', a, 0)
    expect(b!.score).toBe(29997)
    expect(parseInfo('info string hello', b, 0)).toBe(b)
  })

  it('số luồng: hardwareConcurrency - 1, tối đa 4, ít nhất 1', () => {
    expect(engineThreads(1)).toBe(1)
    expect(engineThreads(2)).toBe(1)
    expect(engineThreads(4)).toBe(3)
    expect(engineThreads(16)).toBe(4)
  })
})
