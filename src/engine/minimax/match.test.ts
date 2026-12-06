// Đấu cặp giữa các cấp minimax. Chạy lâu (cặp 4-3 mất vài chục phút) nên mặc định bỏ qua.
// Chạy: npm run match:levels            (cả 3 cặp)
//       npm run match:levels -- -t "4 vs 3"   (một cặp)

import { describe, expect, it } from 'vitest'
import { playMatch, type MoveTimes } from './match'

const ENABLED = import.meta.env.MODE === 'match'

async function report(strong: number, weak: number) {
  const times: MoveTimes = {}
  const s = await playMatch(strong, weak, times)
  const lines = [
    `=== Cấp ${strong} vs cấp ${weak}: ${s.strongWins} thắng / ${s.draws} hoà / ${s.weakWins} thua (theo góc nhìn cấp ${strong})`,
    ...s.games.map(
      (g) =>
        `  Đỏ cấp ${g.red} - Đen cấp ${g.black}: ${g.winner ? `${g.winner === 'red' ? 'Đỏ' : 'Đen'} thắng` : 'hoà'} (${g.reason}, ${g.plies} nửa nước)`,
    ),
    ...(Object.entries(times) as [string, number[]][]).map(([lvl, ts]) => {
      const avg = ts.reduce((a, b) => a + b, 0) / ts.length
      return `  thời gian cấp ${lvl}: ${ts.length} nước, TB ${avg.toFixed(0)} ms, max ${Math.max(...ts).toFixed(0)} ms`
    }),
  ]
  console.log(lines.join('\n'))
  return s
}

describe.runIf(ENABLED)('Đấu cặp các cấp minimax', () => {
  for (const [strong, weak] of [
    [2, 1],
    [3, 2],
    [4, 3],
  ] as const) {
    it(`${strong} vs ${weak}`, { timeout: 3 * 60 * 60 * 1000 }, async () => {
      const s = await report(strong, weak)
      expect(s.strongWins).toBeGreaterThan(s.weakWins)
    })
  }
})
