// Lưu cài đặt người chơi (đối thủ/cấp độ, màu quân) và ván đang chơi vào localStorage.
// Mọi truy cập đều bọc try/catch: chế độ riêng tư, bị chặn cookie, hết dung lượng... thì bỏ qua.

import { moveToUci, toFen, uciToMove } from './core/fen'
import { createGame, playMove, type Game } from './core/game'
import type { Color, ColorChoice } from './core/types'
import { LEVELS } from './engine/levels'

export interface Settings {
  /** 0 = hai người, 1..5 = cấp độ của máy. */
  opponent: number
  /** Màu đang cầm (với ván ngẫu nhiên là màu đã bốc thăm). */
  playerColor: Color
  /** Lựa chọn màu ở sảnh; thiếu (dữ liệu cũ) thì coi như bằng playerColor. */
  colorChoice?: ColorChoice
}

const KEY = 'co-tuong:settings:v1'
export const DEFAULT_SETTINGS: Settings = { opponent: 1, playerColor: 'red', colorChoice: 'red' }

const isColorChoice = (v: unknown): v is ColorChoice => v === 'red' || v === 'black' || v === 'random'

function isValid(value: unknown): value is Settings {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  const opponentOk = v.opponent === 0 || LEVELS.some((l) => l.level === v.opponent)
  return opponentOk && (v.playerColor === 'red' || v.playerColor === 'black')
}

export function loadSettings(): Settings {
  try {
    const raw = globalThis.localStorage?.getItem(KEY)
    if (!raw) return { ...DEFAULT_SETTINGS }
    const parsed: unknown = JSON.parse(raw)
    if (!isValid(parsed)) return { ...DEFAULT_SETTINGS }
    const choice = (parsed as { colorChoice?: unknown }).colorChoice
    return {
      opponent: parsed.opponent,
      playerColor: parsed.playerColor,
      colorChoice: isColorChoice(choice) ? choice : parsed.playerColor,
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(settings: Settings): void {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(settings))
  } catch {
    // bỏ qua: không lưu được thì lần sau dùng mặc định
  }
}

// ---- Ván đang chơi: lưu lại để "Tiếp tục" từ sảnh ----

export interface SavedGame extends Settings {
  game: Game
}

const GAME_KEY = 'co-tuong:game:v1'

interface StoredGame extends Settings {
  startFen: string
  moves: string[]
}

export function saveGame(saved: SavedGame): void {
  try {
    const data: StoredGame = {
      opponent: saved.opponent,
      playerColor: saved.playerColor,
      startFen: toFen(saved.game.positions[0]!),
      moves: saved.game.moves.map(moveToUci),
    }
    globalThis.localStorage?.setItem(GAME_KEY, JSON.stringify(data))
  } catch {
    // bỏ qua
  }
}

export function clearSavedGame(): void {
  try {
    globalThis.localStorage?.removeItem(GAME_KEY)
  } catch {
    // bỏ qua
  }
}

/** Đọc ván đã lưu; dữ liệu hỏng hoặc nước đi không hợp lệ thì trả về null. */
export function loadSavedGame(): SavedGame | null {
  try {
    const raw = globalThis.localStorage?.getItem(GAME_KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as Partial<StoredGame>
    const { startFen, moves } = data
    if (typeof startFen !== 'string' || !Array.isArray(moves) || !isValid(data)) return null
    let game = createGame(startFen)
    for (const uci of moves) game = playMove(game, uciToMove(String(uci)))
    return { opponent: data.opponent, playerColor: data.playerColor, game }
  } catch {
    return null
  }
}
