// Chuyển cấu hình cấp độ (levels.ts) thành tham số search minimax.

import { getLevel } from '../levels'
import { UNLIMITED_DEPTH, type SearchParams } from './search'

const DEFAULT_TIME_LIMIT_MS = 2500

export function paramsForLevel(level: number, overrides: Partial<SearchParams> = {}): SearchParams {
  const cfg = getLevel(level)
  if (cfg.engine !== 'minimax') throw new Error(`Cấp ${level} không dùng minimax`)
  return {
    maxDepth: cfg.depth ?? UNLIMITED_DEPTH,
    timeLimitMs: cfg.timeLimitMs ?? DEFAULT_TIME_LIMIT_MS,
    quiescence: cfg.quiescence ?? true,
    randomness: cfg.randomness ?? 0,
    randomMargin: cfg.randomMargin,
    ...overrides,
  }
}
