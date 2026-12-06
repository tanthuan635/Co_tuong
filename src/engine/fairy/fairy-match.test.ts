// Đấu thử Fairy-Stockfish (chạy trên Node bằng worker_threads) với minimax cấp 4.
// Chạy lâu (mỗi ván vài phút) nên mặc định bỏ qua.
// Chạy: npm run match:fairy                       (tất cả)
//       npm run match:fairy -- -t "skill 5"       (một trận)

import { describe, expect, it } from 'vitest'
import { getLevel } from '../levels'
import { formatMatch, minimaxPlayer, OPENINGS, playMatch, type MoveTimes, type Player } from '../minimax/match'
import type { GameRequest } from '../types'
import { engineThreads } from './support'
import { parseBestMove, searchCommands, setupCommands } from './uci'

const ENABLED = import.meta.env.MODE === 'match'

interface StockfishInstance {
  postMessage(cmd: string): void
  addMessageListener(fn: (line: string) => void): void
}

/** Khởi động Fairy-Stockfish trên Node. Không có @types/node nên import module Node qua chuỗi động. */
async function startNodeFairy(threads: number): Promise<StockfishInstance> {
  const nodeModule = 'node:module'
  const { createRequire } = (await import(/* @vite-ignore */ nodeModule)) as {
    createRequire: (url: string) => (id: string) => unknown
  }
  // Emscripten bản cũ thấy có fetch (Node 18+) sẽ dùng fetch để đọc file wasm và lỗi => tắt đi
  delete (globalThis as { fetch?: unknown }).fetch
  const factory = createRequire(import.meta.url)('fairy-stockfish-nnue.wasm/stockfish.js') as () => Promise<StockfishInstance>
  const sf = await factory()
  await uci(sf, ['uci'], 'uciok')
  await uci(sf, [...setupCommands(threads), 'isready'], 'readyok')
  return sf
}

function uci(sf: StockfishInstance, cmds: string[], until: string): Promise<string> {
  return new Promise((resolve) => {
    let done = false
    sf.addMessageListener((line) => {
      if (!done && line.startsWith(until)) {
        done = true
        resolve(line)
      }
    })
    for (const c of cmds) sf.postMessage(c)
  })
}

function fairyPlayer(sf: StockfishInstance, name: string, skillLevel: number, movetimeMs: number): Player {
  return {
    name,
    async move(game: GameRequest) {
      const line = await uci(sf, searchCommands(game, skillLevel, movetimeMs), 'bestmove')
      return parseBestMove(line)!
    },
  }
}

const OPENINGS_6 = OPENINGS.slice(0, 3) // 3 khai cuộc x 2 màu = 6 ván
const MAX_PLIES = 240

describe.runIf(ENABLED)('Fairy-Stockfish vs minimax cấp 4', () => {
  const level5 = getLevel(5)
  const movetime = level5.movetimeMs ?? 2000
  const threads = engineThreads(12)

  const cases: { name: string; skill: number }[] = [
    { name: `cấp 5 (skill ${level5.skillLevel})`, skill: level5.skillLevel ?? 20 },
    { name: 'skill 10', skill: 10 },
    { name: 'skill 5', skill: 5 },
    { name: 'skill 0', skill: 0 },
  ]

  for (const c of cases) {
    it(c.name, { timeout: 4 * 60 * 60 * 1000 }, async () => {
      const sf = await startNodeFairy(threads)
      const times: MoveTimes = {}
      const s = await playMatch(
        fairyPlayer(sf, `Fairy ${c.name}`, c.skill, movetime),
        minimaxPlayer(4, 4000),
        times,
        OPENINGS_6,
        MAX_PLIES,
      )
      console.log(`[threads=${threads}, movetime=${movetime}ms]\n` + formatMatch(s, times))
      expect(s.games).toHaveLength(6)
    })
  }
})
