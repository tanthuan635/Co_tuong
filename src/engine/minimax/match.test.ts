// Đấu cặp giữa các cấp minimax. Chạy lâu (cặp 4-3 mất khoảng 20 phút) nên mặc định bỏ qua.
// Chạy: npm run match:levels                 (cả 3 cặp)
//       npm run match:levels -- -t "4 vs 3"   (một cặp)

import { describe, expect, it } from 'vitest'
import { formatMatch, minimaxPlayer, playMatch, type MoveTimes } from './match'

const ENABLED = import.meta.env.MODE === 'match'

describe.runIf(ENABLED)('Đấu cặp các cấp minimax', () => {
  for (const [strong, weak] of [
    [2, 1],
    [3, 2],
    [4, 3],
  ] as const) {
    it(`${strong} vs ${weak}`, { timeout: 3 * 60 * 60 * 1000 }, async () => {
      const times: MoveTimes = {}
      const s = await playMatch(minimaxPlayer(strong, 1000), minimaxPlayer(weak, 2000), times)
      console.log(formatMatch(s, times))
      expect(s.aWins).toBeGreaterThan(s.bWins)
    })
  }
})
