// Cho hai "người chơi" (cấp minimax, Fairy-Stockfish...) đấu với nhau để đo sức mạnh.
// Không dùng trong app.

import { START_FEN, moveToUci, uciToMove } from '../../core/fen'
import { createGame, currentPosition, gameResult, playMove } from '../../core/game'
import type { Color } from '../../core/types'
import type { GameRequest } from '../types'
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

export interface Player {
  name: string
  /** Trả về nước đi UCI. */
  move(game: GameRequest): Promise<string>
}

export interface GameRecord {
  red: string
  black: string
  winner: Color | null
  reason: string
  plies: number
}

export interface MoveTimes {
  [player: string]: number[]
}

const REASON_LABEL: Record<string, string> = {
  checkmate: 'chiếu bí',
  stalemate: 'hết nước đi',
  'perpetual-check': 'chiếu mãi',
  repetition: 'hoà lặp 3 lần',
  'fifty-move': 'hoà 50 nước',
}

/** Nhả luồng giữa các nước để test runner không bị treo khi một ván chạy lâu. */
const yieldToRunner = () => new Promise<void>((r) => setTimeout(r, 0))

/** Người chơi minimax theo cấp. Xoá bảng hoán vị trước mỗi nước vì nhiều cấp chạy chung một tiến trình. */
export function minimaxPlayer(level: number, seed = 1): Player {
  const rng = seededRng(seed)
  return {
    name: `cấp ${level}`,
    async move(game) {
      clearTT()
      await yieldToRunner()
      return searchBestMove(game, paramsForLevel(level, { rng })).move!
    },
  }
}

export async function playGame(
  red: Player,
  black: Player,
  opening: string[],
  times: MoveTimes,
  maxPlies = 300,
): Promise<GameRecord> {
  let game = createGame(START_FEN)
  for (const uci of opening) game = playMove(game, uciToMove(uci))

  while (game.moves.length < maxPlies) {
    // Trọng tài dùng đúng luật của game (core/game.ts): chiếu bí, hết nước, chiếu mãi, hoà lặp / 50 nước
    const result = gameResult(game)
    if (result.status !== 'ongoing') {
      const winner = result.status === 'draw' ? null : result.winner
      const key = result.status === 'draw' ? result.reason : result.status
      const reason = REASON_LABEL[key] ?? key
      return { red: red.name, black: black.name, winner, reason, plies: game.moves.length }
    }
    const player = currentPosition(game).turn === 'red' ? red : black
    const t0 = performance.now()
    const uci = await player.move({ startFen: START_FEN, moves: game.moves.map(moveToUci) })
    ;(times[player.name] ??= []).push(performance.now() - t0)
    game = playMove(game, uciToMove(uci))
  }
  return { red: red.name, black: black.name, winner: null, reason: `quá ${maxPlies} nửa nước`, plies: game.moves.length }
}

export interface MatchSummary {
  a: string
  b: string
  aWins: number
  bWins: number
  draws: number
  games: GameRecord[]
}

/** `a` đấu `b`, mỗi khai cuộc 2 ván đổi màu. */
export async function playMatch(
  a: Player,
  b: Player,
  times: MoveTimes,
  openings = OPENINGS,
  maxPlies = 300,
): Promise<MatchSummary> {
  const games: GameRecord[] = []
  for (const opening of openings) {
    games.push(await playGame(a, b, opening, times, maxPlies))
    games.push(await playGame(b, a, opening, times, maxPlies))
  }
  const winnerName = (g: GameRecord) => (g.winner === null ? null : g.winner === 'red' ? g.red : g.black)
  return {
    a: a.name,
    b: b.name,
    aWins: games.filter((g) => winnerName(g) === a.name).length,
    bWins: games.filter((g) => winnerName(g) === b.name).length,
    draws: games.filter((g) => g.winner === null).length,
    games,
  }
}

/** In kết quả trận đấu ra dạng văn bản. */
export function formatMatch(s: MatchSummary, times: MoveTimes): string {
  return [
    `=== ${s.a} vs ${s.b}: ${s.aWins} thắng / ${s.draws} hoà / ${s.bWins} thua (theo góc nhìn ${s.a})`,
    ...s.games.map(
      (g) =>
        `  Đỏ ${g.red} - Đen ${g.black}: ${g.winner ? `${g.winner === 'red' ? 'Đỏ' : 'Đen'} thắng` : 'hoà'} (${g.reason}, ${g.plies} nửa nước)`,
    ),
    ...(Object.entries(times) as [string, number[]][]).map(([name, ts]) => {
      const avg = ts.reduce((x, y) => x + y, 0) / ts.length
      return `  thời gian ${name}: ${ts.length} nước, TB ${avg.toFixed(0)} ms, max ${Math.max(...ts).toFixed(0)} ms`
    }),
  ].join('\n')
}
