// Lưu cài đặt người chơi (đối thủ/cấp độ, màu quân) vào localStorage.
// Mọi truy cập đều bọc try/catch: chế độ riêng tư, bị chặn cookie, hết dung lượng... thì bỏ qua.

import type { Color } from './core/types'
import { LEVELS } from './engine/levels'

export interface Settings {
  /** 0 = hai người, 1..5 = cấp độ của máy. */
  opponent: number
  playerColor: Color
}

const KEY = 'co-tuong:settings:v1'
export const DEFAULT_SETTINGS: Settings = { opponent: 1, playerColor: 'red' }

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
    return isValid(parsed) ? { opponent: parsed.opponent, playerColor: parsed.playerColor } : { ...DEFAULT_SETTINGS }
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
