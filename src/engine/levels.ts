export type EngineKind = 'minimax' | 'fairy'

export interface LevelConfig {
  level: number
  label: string
  engine: EngineKind
  // minimax
  depth?: number // bỏ trống = không giới hạn độ sâu, chỉ giới hạn thời gian
  timeLimitMs?: number // giới hạn thời gian nghĩ, ngoài giới hạn độ sâu
  quiescence?: boolean // mặc định true
  randomness?: number // 0..1, xác suất chọn ngẫu nhiên thay vì luôn đi nước tốt nhất
  randomMargin?: number // khi chọn ngẫu nhiên: nước kém nước tốt nhất không quá chừng này điểm
  // fairy-stockfish
  skillLevel?: number // 0..20
  movetimeMs?: number
}

export const LEVELS: LevelConfig[] = [
  // Không có quiescence nên không thấy nước ăn lại: thỉnh thoảng hớ quân thật
  {
    level: 1,
    label: 'Gà',
    engine: 'minimax',
    depth: 1,
    quiescence: false,
    randomness: 0.5,
    randomMargin: 350,
    timeLimitMs: 1000,
  },
  { level: 2, label: 'Dễ', engine: 'minimax', depth: 3, randomness: 0.5, randomMargin: 50, timeLimitMs: 1500 },
  { level: 3, label: 'Trung bình', engine: 'minimax', depth: 6, timeLimitMs: 2500 },
  { level: 4, label: 'Khó', engine: 'minimax', timeLimitMs: 2000 },
  { level: 5, label: 'Trùm', engine: 'fairy', skillLevel: 20, movetimeMs: 3000 },
]

export const getLevel = (level: number): LevelConfig => {
  const cfg = LEVELS.find((l) => l.level === level)
  if (!cfg) throw new Error(`Không có cấp độ ${level}`)
  return cfg
}
