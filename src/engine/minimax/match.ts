// Cho hai cấp minimax đấu với nhau (dùng để đo sức mạnh, không dùng trong app).

import { START_FEN, moveToUci, uciToMove } from '../../core/fen'
import { createGame, currentPosition, gameResult, playMove } from '../../core/game'
import type { Color } from '../../core/types'
import { paramsForLevel } from './params'
import { clearTT, searchBestMove, seededRng } from './search'

/** Khai cuộc mở đầu (nước Đỏ + nước Đen) để các ván không giống hệt nhau. */
export const OPENINGS: string[][] = [
  ['h3e3', 'h10g8'], // pháo đầu - bình phong mã
  ['b1c3', 'b10c8'], // khởi mã
  ['c4c5', 'g7g6'], // tiên nhân chỉ lộ
  ['h3e3', 'h8e8'], // thuận pháo
  ['g1e3', 'h8e8'], // phi tượng - pháo đầu
]

export interface GameRecord {
  red: number
  black: number
  winner: Color | null
  reason: string
  plies: number
}

export interface MoveTimes {
  [level: number]: number[]
}

/** Nhả luồng giữa các nước để test runner không bị treo khi một ván chạy lâu. */
const yieldToRunner = () => new Promise<void>((r) => setTimeout(r, 0))

export async function playGame(
  red: number,
  black: number,
  opening: string[],
  seed: number,
  times: MoveTimes,
  maxPlies = 300,
): Promise<GameRecord> {
  const rng = seededRng(seed)
  let game = createGame(START_FEN)
  for (const uci of opening) game = playMove(game, uciToMove(uci))

  while (game.moves.length < maxPlies) {
    const result = gameResult(game)
    if (result.status !== 'ongoing') {
      const winner = result.status === 'draw' ? null : result.winner
      const reason = result.status === 'draw' ? result.reason : result.status
      return { red, black, winner, reason, plies: game.moves.length }
    }
    const level = currentPosition(game).turn === 'red' ? red : black
    // Hai cấp chạy chung một tiến trình nên phải xoá bảng hoán vị trước mỗi nước,
    // nếu không cấp yếu sẽ đọc được kết quả tìm sâu của cấp mạnh.
    clearTT()
    await yieldToRunner()
    const r = searchBestMove(
      { startFen: START_FEN, moves: game.moves.map(moveToUci) },
      paramsForLevel(level, { rng }),
    )
    ;(times[level] ??= []).push(r.timeMs)
    game = playMove(game, uciToMove(r.move!))
  }
  return { red, black, winner: null, reason: `quá ${maxPlies} nửa nước`, plies: game.moves.length }
}

export interface MatchSummary {
  strong: number
  weak: number
  strongWins: number
  weakWins: number
  draws: number
  games: GameRecord[]
}

/** Cấp `strong` đấu cấp `weak`, mỗi khai cuộc 2 ván đổi màu. */
export async function playMatch(
  strong: number,
  weak: number,
  times: MoveTimes,
  openings = OPENINGS,
): Promise<MatchSummary> {
  const games: GameRecord[] = []
  for (const [i, opening] of openings.entries()) {
    games.push(await playGame(strong, weak, opening, 1000 + i * 2, times))
    games.push(await playGame(weak, strong, opening, 1001 + i * 2, times))
  }
  const winnerLevel = (g: GameRecord) => (g.winner === null ? null : g.winner === 'red' ? g.red : g.black)
  return {
    strong,
    weak,
    strongWins: games.filter((g) => winnerLevel(g) === strong).length,
    weakWins: games.filter((g) => winnerLevel(g) === weak).length,
    draws: games.filter((g) => g.winner === null).length,
    games,
  }
}
