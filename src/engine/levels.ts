export type EngineKind = 'minimax' | 'fairy'

export interface LevelConfig {
  level: number
  label: string
  engine: EngineKind
  // minimax
  depth?: number
  randomness?: number // 0..1, xác suất chọn nước ngẫu nhiên trong top nước tốt
  timeLimitMs?: number // giới hạn thời gian nghĩ, ngoài giới hạn độ sâu
  // fairy-stockfish
  skillLevel?: number // 0..20
  movetimeMs?: number
}

export const LEVELS: LevelConfig[] = [
  { level: 1, label: 'Gà', engine: 'minimax', depth: 1, randomness: 0.4, timeLimitMs: 1000 },
  { level: 2, label: 'Dễ', engine: 'minimax', depth: 2, randomness: 0.1, timeLimitMs: 1500 },
  { level: 3, label: 'Trung bình', engine: 'minimax', depth: 4, timeLimitMs: 2500 },
  { level: 4, label: 'Khó', engine: 'fairy', skillLevel: 8, movetimeMs: 800 },
  { level: 5, label: 'Trùm', engine: 'fairy', skillLevel: 20, movetimeMs: 2000 },
]

export const getLevel = (level: number): LevelConfig => {
  const cfg = LEVELS.find((l) => l.level === level)
  if (!cfg) throw new Error(`Không có cấp độ ${level}`)
  return cfg
}
