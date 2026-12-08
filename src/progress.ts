// Mở khoá cấp độ: thắng máy ở cấp cao nhất đã mở thì mở cấp kế tiếp.
// Chỉ lưu localStorage (không có backend). Phần logic là hàm thuần để test.

import { START_FEN, parseFen } from './core/fen'
import { gameResult, positionKey, type Game } from './core/game'
import type { Color } from './core/types'
import { LEVELS } from './engine/levels'

export const MIN_LEVEL = 1
export const MAX_LEVEL = Math.max(...LEVELS.map((l) => l.level))

const KEY = 'co-tuong:progress:v1'
const START_KEY = positionKey(parseFen(START_FEN))

export interface Progress {
  maxUnlockedLevel: number
}

/** Giá trị hợp lệ là số nguyên trong [1, 5]; còn lại coi như chưa mở gì (cấp 1). */
export function sanitizeUnlocked(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= MIN_LEVEL && value <= MAX_LEVEL
    ? value
    : MIN_LEVEL
}

/** Đọc từ chuỗi JSON đã lưu (null/hỏng => cấp 1). */
export function parseProgress(raw: string | null): Progress {
  if (!raw) return { maxUnlockedLevel: MIN_LEVEL }
  try {
    const data: unknown = JSON.parse(raw)
    const value = data && typeof data === 'object' ? (data as Record<string, unknown>).maxUnlockedLevel : undefined
    return { maxUnlockedLevel: sanitizeUnlocked(value) }
  } catch {
    return { maxUnlockedLevel: MIN_LEVEL }
  }
}

/**
 * Ván này có được tính là người chơi thắng máy để mở khoá không:
 * đánh với máy, bắt đầu từ thế cờ ban đầu (không load FEN), và người chơi thắng
 * (chiếu bí, đối phương hết nước đi, hoặc đối phương thua do chiếu mãi). Có undo vẫn tính.
 */
export function isQualifyingWin(game: Game, opponent: number, playerColor: Color): boolean {
  if (opponent < MIN_LEVEL) return false
  if (positionKey(game.positions[0]!) !== START_KEY) return false
  const r = gameResult(game)
  if (r.status !== 'checkmate' && r.status !== 'stalemate' && r.status !== 'perpetual-check') return false
  return r.winner === playerColor
}

/** Cấp cao nhất đã mở sau một ván thắng ở cấp `level`. */
export function unlockAfterWin(maxUnlocked: number, level: number): number {
  return level === maxUnlocked ? Math.min(MAX_LEVEL, maxUnlocked + 1) : maxUnlocked
}

export interface WinOutcome {
  /** Cấp cao nhất đã mở sau ván này. */
  maxUnlocked: number
  /** Cấp vừa được mở (null nếu không mở thêm). */
  unlocked: number | null
  /** Thắng cấp cao nhất khi đã mở hết các cấp: hiện lời chúc mừng riêng. */
  champion: boolean
}

/** Kết quả của một ván thắng hợp lệ ở cấp `level`. */
export function outcomeOfWin(maxUnlocked: number, level: number): WinOutcome {
  const after = unlockAfterWin(maxUnlocked, level)
  return {
    maxUnlocked: after,
    unlocked: after > maxUnlocked ? after : null,
    champion: maxUnlocked === MAX_LEVEL && level === MAX_LEVEL,
  }
}

/** Cấp được phép chọn: 0 (hai người) luôn mở; cấp chưa mở lùi về cấp cao nhất đã mở. */
export function clampLevel(level: number, maxUnlocked: number): number {
  if (level <= 0) return 0
  return Math.min(level, maxUnlocked)
}

export function loadProgress(): Progress {
  try {
    return parseProgress(globalThis.localStorage?.getItem(KEY) ?? null)
  } catch {
    return { maxUnlockedLevel: MIN_LEVEL }
  }
}

export function saveProgress(progress: Progress): void {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify({ maxUnlockedLevel: sanitizeUnlocked(progress.maxUnlockedLevel) }))
  } catch {
    // bỏ qua: không lưu được thì lần sau bắt đầu lại từ cấp 1
  }
}

export const PROGRESS_STORAGE_KEY = KEY
