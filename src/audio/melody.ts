// Sinh giai điệu ngũ cung (hàm thuần, có test). Không phụ thuộc Web Audio.
//
// Thang C D E G A, 2 quãng tám (C4..A5) => 10 bậc, bậc 0 = C4.
// Quy tắc: chủ yếu đi bậc liền kề, đôi khi cách một bậc, thỉnh thoảng nhảy quãng; không lặp một nốt
// quá `maxRepeat` lần liền; câu nhạc 4–8 nốt, nốt cuối câu về nốt "ổn định" (C hoặc G) và ngân dài,
// rồi nghỉ; thỉnh thoảng có nốt luyến (glide) sang bậc kề như đàn tranh. Cùng seed => cùng giai điệu.

export const NOTE_NAMES = ['C4', 'D4', 'E4', 'G4', 'A4', 'C5', 'D5', 'E5', 'G5', 'A5'] as const
export const SCALE_FREQS = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.26, 783.99, 880.0] as const
export const DEGREES = SCALE_FREQS.length
/** Bậc "ổn định" để kết câu: C4, G4, C5, G5. */
export const STABLE_DEGREES = [0, 3, 5, 8] as const

export type MelodyEvent =
  | { kind: 'note'; degree: number; beats: number; glideTo?: number; velocity: number }
  | { kind: 'rest'; beats: number }

export interface MelodyParams {
  phraseMin: number
  phraseMax: number
  /** Nghỉ giữa các câu (phách): độ thưa của giai điệu. */
  restMin: number
  restMax: number
  /** Xác suất đi bậc liền kề / cách một bậc / nhảy quãng (3–4 bậc). Phần còn lại: lặp nốt. */
  stepChance: number
  skipChance: number
  leapChance: number
  glideChance: number
  maxRepeat: number
}

export const DEFAULT_MELODY: MelodyParams = {
  phraseMin: 4,
  phraseMax: 8,
  restMin: 2,
  restMax: 4,
  stepChance: 0.66,
  skipChance: 0.2,
  leapChance: 0.08,
  glideChance: 0.12,
  maxRepeat: 3,
}

/** Bộ sinh số ngẫu nhiên có seed (mulberry32), trả về [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const clampDeg = (d: number) => Math.min(DEGREES - 1, Math.max(0, d))

/** Sinh `phrases` câu nhạc (mỗi câu kèm một quãng nghỉ ở sau). */
export function generateMelody(seed: number, phrases: number, params: Partial<MelodyParams> = {}): MelodyEvent[] {
  const p = { ...DEFAULT_MELODY, ...params }
  const rnd = mulberry32(seed)
  const randInt = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1))
  const sign = () => (rnd() < 0.5 ? -1 : 1)
  const out: MelodyEvent[] = []
  let deg = randInt(2, 6)
  let repeat = 0

  for (let ph = 0; ph < phrases; ph++) {
    const len = randInt(p.phraseMin, p.phraseMax)
    for (let i = 0; i < len; i++) {
      const last = i === len - 1
      if (i > 0 || ph > 0) {
        const r = rnd()
        let interval: number
        if (r < p.stepChance) interval = sign()
        else if (r < p.stepChance + p.skipChance) interval = 2 * sign()
        else if (r < p.stepChance + p.skipChance + p.leapChance) interval = randInt(3, 4) * sign()
        else interval = 0
        // Lặp nốt quá giới hạn thì buộc đi bậc
        if (interval === 0 && repeat + 1 >= p.maxRepeat) interval = sign()
        let next = deg + interval
        // Chạm biên thì dội lại
        if (next < 0 || next >= DEGREES) next = deg - interval
        next = clampDeg(next)
        // Nốt cuối câu: kéo về bậc ổn định gần nhất
        if (last && !(STABLE_DEGREES as readonly number[]).includes(next)) {
          next = STABLE_DEGREES.reduce((best, s) => (Math.abs(s - next) < Math.abs(best - next) ? s : best), STABLE_DEGREES[0])
        }
        repeat = next === deg ? repeat + 1 : 0
        // Sau khi kéo về bậc ổn định vẫn có thể trùng nốt quá giới hạn: dời sang bậc ổn định khác
        if (repeat + 1 > p.maxRepeat) {
          next = STABLE_DEGREES.find((s) => s !== deg) ?? clampDeg(deg + 1)
          repeat = 0
        }
        deg = next
      }
      const beats = last ? (rnd() < 0.5 ? 2 : 3) : ([0.5, 1, 1, 1, 1.5, 2][randInt(0, 5)] as number)
      const ev: MelodyEvent = { kind: 'note', degree: deg, beats, velocity: 0.55 + rnd() * 0.3 }
      // Luyến: trên nốt đủ dài, sang bậc kề (thường là lên, như nhấn dây đàn tranh)
      if (!last && beats >= 1 && rnd() < p.glideChance) {
        const target = deg + (rnd() < 0.75 ? 1 : -1)
        if (target >= 0 && target < DEGREES) ev.glideTo = target
      }
      out.push(ev)
    }
    out.push({ kind: 'rest', beats: randInt(p.restMin, p.restMax) })
  }
  return out
}

// ---- Bè sáo phía sau (hàm thuần, có test) ----
//
// Bè là những nốt ngân dài, thường thấp hơn giai điệu 2–3 bậc ngũ cung (quãng 3–4, luôn êm vì cùng thang),
// đổi nốt mỗi `holdBeats` phách, đi liền mạch (mỗi lần đổi không quá 2 bậc) và không trùng nốt với
// giai điệu lúc vào. Trong quãng nghỉ giữa các câu, thỉnh thoảng sáo "đáp" lại bằng nốt kết của câu.

export interface HarmonyEvent {
  /** Phách bắt đầu, tính từ đầu đoạn giai điệu. */
  startBeat: number
  degree: number
  beats: number
  /** Nốt đáp trong quãng nghỉ (nhỏ hơn một chút). */
  echo?: boolean
}

export interface HarmonyParams {
  /** Độ dài mỗi nốt bè (phách). */
  holdBeats: number
  /** Xác suất sáo đáp lại trong quãng nghỉ. */
  echoChance: number
}

export const DEFAULT_HARMONY: HarmonyParams = { holdBeats: 2, echoChance: 0.5 }

/** Nốt giai điệu đang vang ở phách `beat` (null nếu đang nghỉ). */
function melodyAt(timeline: { start: number; end: number; degree: number | null }[], beat: number): number | null {
  for (const t of timeline) if (beat >= t.start && beat < t.end) return t.degree
  return null
}

export function generateHarmony(melody: MelodyEvent[], seed: number, params: Partial<HarmonyParams> = {}): HarmonyEvent[] {
  const p = { ...DEFAULT_HARMONY, ...params }
  const rnd = mulberry32(seed ^ 0x5f3759df)
  // Dựng dòng thời gian của giai điệu
  const timeline: { start: number; end: number; degree: number | null }[] = []
  let beat = 0
  for (const ev of melody) {
    timeline.push({ start: beat, end: beat + ev.beats, degree: ev.kind === 'note' ? ev.degree : null })
    beat += ev.beats
  }
  const out: HarmonyEvent[] = []
  let prev: number | null = null
  let lastNote: number | null = null

  for (const seg of timeline) {
    if (seg.degree === null) {
      // Quãng nghỉ: đôi khi sáo đáp bằng nốt kết câu (hạ một quãng tám nếu được cho ấm)
      if (lastNote !== null && seg.end - seg.start >= 2 && rnd() < p.echoChance) {
        const deg = lastNote >= 5 ? lastNote - 5 : lastNote
        out.push({ startBeat: seg.start + 0.5, degree: deg, beats: seg.end - seg.start - 0.5, echo: true })
        prev = deg
      }
      continue
    }
    lastNote = seg.degree
  }

  // Bè chính: đi theo từng câu, đổi nốt mỗi holdBeats phách
  const phrases: { start: number; end: number }[] = []
  let cur: { start: number; end: number } | null = null
  for (const seg of timeline) {
    if (seg.degree !== null) {
      if (!cur) cur = { start: seg.start, end: seg.end }
      else cur.end = seg.end
    } else if (cur) {
      phrases.push(cur)
      cur = null
    }
  }
  if (cur) phrases.push(cur)

  prev = null
  for (const ph of phrases) {
    for (let b = ph.start; b < ph.end; b += p.holdBeats) {
      const mel = melodyAt(timeline, b)
      if (mel === null) continue
      const len = Math.min(p.holdBeats, ph.end - b)
      if (len < 1) continue
      // Ứng viên: dưới giai điệu 2 hoặc 3 bậc; sát đáy thì lên trên 2–3 bậc
      let candidates = [mel - 2, mel - 3].filter((d) => d >= 0)
      if (!candidates.length) candidates = [mel + 2, mel + 3].filter((d) => d < DEGREES)
      // Liền mạch: ưu tiên ứng viên gần nốt bè trước (không nhảy quá 2 bậc nếu tránh được)
      if (prev !== null) {
        const smooth = candidates.filter((d) => Math.abs(d - prev!) <= 2)
        if (smooth.length) candidates = smooth
      }
      const pick = candidates[Math.floor(rnd() * candidates.length)]!
      out.push({ startBeat: b, degree: pick, beats: len })
      prev = pick
    }
  }
  return out.sort((a, b) => a.startBeat - b.startBeat)
}
