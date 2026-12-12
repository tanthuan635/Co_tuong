// Nhạc nền tự sinh: tiếng đàn tranh (Karplus-Strong) chơi giai điệu ngũ cung từ melody.ts,
// sáo trúc thổi bè phía sau (nốt ngân dài thấp hơn 2–3 bậc, đáp lại trong quãng nghỉ),
// nền là drone nốt C trầm rất nhỏ, có reverb nhẹ (ConvolverNode với impulse tự sinh).
// Mặc định tắt; bật/tắt có fade 1,5 giây; tạm dừng khi tab bị ẩn.
import { watch } from 'vue'
import { audio, onAudioReady, type Buses } from './context'
import {
  generateHarmony,
  generateMelody,
  SCALE_FREQS,
  type HarmonyParams,
  type MelodyEvent,
  type MelodyParams,
} from './melody'
import { pluckBuffer } from './pluck'
import { audioSettings } from './settings'

/** Các thông số có thể chỉnh (xem README). */
export const MUSIC_PARAMS = {
  /** Nhịp độ (phách/phút). */
  bpm: 65,
  /** Seed giai điệu: cùng seed thì cùng bản nhạc (mỗi lô 8 câu dùng seed + số lô). */
  seed: 2026,
  /** Độ thưa: số phách nghỉ giữa các câu, và xác suất bỏ bớt nốt ngắn. */
  melody: { restMin: 2, restMax: 4 } as Partial<MelodyParams>,
  /** Độ vang: độ dài đuôi reverb (giây) và tỉ lệ tiếng vang so với tiếng gốc (0..1). */
  reverbSeconds: 2.8,
  reverbWet: 0.32,
  /** Âm lượng drone nốt C trầm (so với giai điệu). */
  droneLevel: 0.05,
  /** Nhạc nhỏ hơn hiệu ứng: hệ số nhân thêm vào âm lượng nhạc. */
  musicGain: 0.55,
  /** Thời gian fade khi bật/tắt (giây). */
  fadeSeconds: 1.5,
  /** Bè sáo: âm lượng (so với đàn tranh), độ vang riêng, độ dài nốt bè và xác suất đáp trong quãng nghỉ. */
  fluteLevel: 0.2,
  fluteReverb: 0.55,
  harmony: { holdBeats: 2, echoChance: 0.5 } as Partial<HarmonyParams>,
}

interface Graph {
  fade: GainNode
  input: GainNode
  /** Bus của sáo: nhỏ hơn, vang hơn để nằm phía sau. */
  flute: GainNode
  droneGain: GainNode
  drones: OscillatorNode[]
}

let graph: Graph | null = null
let timer = 0
let events: MelodyEvent[] = []
let cursor = 0
let batch = 0
let nextTime = 0
let playing = false
/** Các nốt bè của lô hiện tại, đã đổi sang thời điểm tuyệt đối (giây của AudioContext). */
let harmonyQueue: { time: number; degree: number; seconds: number; echo: boolean }[] = []

let breath: AudioBuffer | null = null
function breathBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (breath && breath.sampleRate === ctx.sampleRate) return breath
  const len = Math.floor(ctx.sampleRate * 2)
  breath = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = breath.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  return breath
}

/** Impulse reverb: nhiễu stereo tắt dần theo hàm mũ, làm mềm cho ấm. */
function makeImpulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds)
  const buf = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch)
    let lp = 0
    for (let i = 0; i < len; i++) {
      lp += 0.35 * (Math.random() * 2 - 1 - lp)
      d[i] = lp * Math.pow(1 - i / len, 3.2)
    }
  }
  return buf
}

function buildGraph(a: Buses): Graph {
  const { ctx } = a
  const fade = ctx.createGain()
  fade.gain.value = 0.0001
  fade.connect(a.music)
  // Giai điệu: tiếng gốc + nhánh reverb
  const input = ctx.createGain()
  const dry = ctx.createGain()
  dry.gain.value = 1 - MUSIC_PARAMS.reverbWet * 0.5
  const conv = ctx.createConvolver()
  conv.buffer = makeImpulse(ctx, MUSIC_PARAMS.reverbSeconds)
  const wet = ctx.createGain()
  wet.gain.value = MUSIC_PARAMS.reverbWet
  input.connect(dry).connect(fade)
  input.connect(conv).connect(wet).connect(fade)
  // Sáo: ít tiếng gốc, nhiều tiếng vang hơn đàn tranh => nghe như thổi ở phía sau
  const flute = ctx.createGain()
  flute.gain.value = MUSIC_PARAMS.fluteLevel
  const fluteDry = ctx.createGain()
  fluteDry.gain.value = 1 - MUSIC_PARAMS.fluteReverb * 0.6
  const fluteWet = ctx.createGain()
  fluteWet.gain.value = MUSIC_PARAMS.fluteReverb
  flute.connect(fluteDry).connect(fade)
  flute.connect(fluteWet).connect(conv)
  // Drone: C2 + C3 rất nhỏ, âm lượng dao động chậm
  const droneGain = ctx.createGain()
  droneGain.gain.value = MUSIC_PARAMS.droneLevel
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 0.07
  const lfoDepth = ctx.createGain()
  lfoDepth.gain.value = MUSIC_PARAMS.droneLevel * 0.35
  lfo.connect(lfoDepth).connect(droneGain.gain)
  const drones = [65.41, 130.81, 130.81 * 1.003].map((f, i) => {
    const o = ctx.createOscillator()
    o.type = 'sine'
    o.frequency.value = f
    const g = ctx.createGain()
    g.gain.value = i === 0 ? 1 : 0.3
    o.connect(g).connect(droneGain)
    o.start()
    return o
  })
  lfo.start()
  droneGain.connect(fade)
  drones.push(lfo)
  return { fade, input, flute, droneGain, drones }
}

/**
 * Một nốt sáo trúc: sóng sin + chút tam giác và họa âm bậc 2, qua lọc thông thấp; vào chậm (0,25 s),
 * có tiếng hơi thổi (nhiễu qua bandpass), rung (vibrato) bắt đầu muộn rồi sâu dần, nhả ra mềm.
 */
function flute(a: Buses, g: Graph, t: number, freq: number, seconds: number, level: number) {
  const { ctx } = a
  const end = t + seconds
  const out = ctx.createGain()
  out.gain.setValueAtTime(0.0001, t)
  out.gain.linearRampToValueAtTime(level, t + 0.28)
  out.gain.linearRampToValueAtTime(level * 0.85, Math.max(t + 0.3, end - 0.2))
  out.gain.linearRampToValueAtTime(0.0001, end + 0.35)
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 2400
  lp.Q.value = 0.4
  lp.connect(out).connect(g.flute)

  // Vibrato khoảng 5 Hz, sâu dần sau nửa giây
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 4.8 + Math.random() * 0.8
  const depth = ctx.createGain()
  depth.gain.setValueAtTime(0, t)
  depth.gain.linearRampToValueAtTime(0, t + 0.45)
  depth.gain.linearRampToValueAtTime(freq * 0.007, t + 1.1)
  lfo.connect(depth)

  const parts: [OscillatorType, number, number][] = [
    ['sine', 1, 1],
    ['triangle', 1, 0.22],
    ['sine', 2, 0.07],
  ]
  const nodes: AudioScheduledSourceNode[] = [lfo]
  for (const [type, mult, gain] of parts) {
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.value = freq * mult
    depth.connect(o.frequency)
    const og = ctx.createGain()
    og.gain.value = gain
    o.connect(og).connect(lp)
    nodes.push(o)
  }
  // Hơi thổi: rõ lúc vào nốt rồi nhỏ lại
  const air = ctx.createBufferSource()
  air.buffer = breathBuffer(ctx)
  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = freq * 2.2
  bp.Q.value = 1.1
  const ag = ctx.createGain()
  ag.gain.setValueAtTime(0.0001, t)
  ag.gain.linearRampToValueAtTime(level * 0.35, t + 0.12)
  ag.gain.linearRampToValueAtTime(level * 0.08, t + 0.5)
  ag.gain.linearRampToValueAtTime(0.0001, end + 0.3)
  air.connect(bp).connect(ag).connect(g.flute)
  air.loop = true
  nodes.push(air)
  for (const n of nodes) {
    n.start(t)
    n.stop(end + 0.5)
  }
}

function nextEvent(): MelodyEvent {
  if (cursor >= events.length) {
    const seed = MUSIC_PARAMS.seed + batch
    events = generateMelody(seed, 8, MUSIC_PARAMS.melody)
    batch++
    cursor = 0
    // Bè sáo của lô này, neo vào thời điểm lô bắt đầu
    const beat = 60 / MUSIC_PARAMS.bpm
    const start = nextTime
    harmonyQueue = generateHarmony(events, seed, MUSIC_PARAMS.harmony).map((h) => ({
      time: start + h.startBeat * beat,
      degree: h.degree,
      seconds: h.beats * beat,
      echo: !!h.echo,
    }))
  }
  return events[cursor++]!
}

/** Lên lịch các nốt trong 0,6 giây tới (gọi định kỳ). */
function schedule() {
  const a = audio()
  if (!a || !graph || !playing) return
  const beat = 60 / MUSIC_PARAMS.bpm
  // Tab vừa quay lại / máy bị khựng: không dồn các nốt đã trễ
  if (nextTime < a.ctx.currentTime) nextTime = a.ctx.currentTime + 0.05
  while (nextTime < a.ctx.currentTime + 0.6) {
    const ev = nextEvent()
    if (ev.kind === 'note') {
      const freq = SCALE_FREQS[ev.degree]!
      const src = a.ctx.createBufferSource()
      src.buffer = pluckBuffer(a.ctx, freq, 3, 0.5)
      if (ev.glideTo !== undefined) {
        // Luyến: nhấn dây sau khi gảy, cao độ trượt sang bậc kề
        const ratio = SCALE_FREQS[ev.glideTo]! / freq
        const start = nextTime + Math.min(0.35, ev.beats * beat * 0.4)
        src.playbackRate.setValueAtTime(1, start)
        src.playbackRate.linearRampToValueAtTime(ratio, start + 0.22)
      }
      const g = a.ctx.createGain()
      g.gain.value = ev.velocity * 0.5
      src.connect(g).connect(graph.input)
      src.start(nextTime)
      src.stop(nextTime + 3.2)
    }
    nextTime += ev.beats * beat
  }
  // Sáo: lên lịch các nốt bè sắp tới
  while (harmonyQueue.length && harmonyQueue[0]!.time < a.ctx.currentTime + 0.6) {
    const h = harmonyQueue.shift()!
    if (h.time + h.seconds < a.ctx.currentTime) continue
    flute(a, graph, Math.max(h.time, a.ctx.currentTime + 0.02), SCALE_FREQS[h.degree]!, h.seconds, h.echo ? 0.7 : 1)
  }
}

function fadeTo(target: number, seconds: number) {
  const a = audio()
  if (!a || !graph) return
  const g = graph.fade.gain
  const now = a.ctx.currentTime
  g.cancelScheduledValues(now)
  g.setValueAtTime(Math.max(0.0001, g.value), now)
  g.linearRampToValueAtTime(Math.max(0.0001, target), now + seconds)
}

function start() {
  const a = audio()
  if (!a || playing) return
  try {
    graph ??= buildGraph(a)
    playing = true
    nextTime = a.ctx.currentTime + 0.3
    // Bắt đầu lô mới để bè sáo khớp với giai điệu
    events = []
    cursor = 0
    harmonyQueue = []
    fadeTo(1, MUSIC_PARAMS.fadeSeconds)
    schedule()
    window.clearInterval(timer)
    timer = window.setInterval(schedule, 120)
  } catch {
    playing = false
  }
}

function stop(seconds = MUSIC_PARAMS.fadeSeconds) {
  if (!playing) return
  playing = false
  fadeTo(0, seconds)
  window.clearInterval(timer)
  timer = 0
}

function applyMusicVolume() {
  const a = audio()
  if (!a) return
  try {
    a.music.gain.setTargetAtTime(audioSettings.musicVolume * MUSIC_PARAMS.musicGain, a.ctx.currentTime, 0.05)
  } catch {
    // bỏ qua
  }
}

/** Gắn nhạc nền vào cài đặt: bật/tắt, âm lượng, tab ẩn/hiện. Gọi một lần lúc khởi động. */
export function initMusic(): void {
  if (typeof window === 'undefined') return
  onAudioReady(() => {
    applyMusicVolume()
    if (audioSettings.musicOn && document.visibilityState === 'visible') start()
  })
  watch(
    () => audioSettings.musicOn,
    (on) => (on ? start() : stop()),
  )
  watch(() => audioSettings.musicVolume, applyMusicVolume)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') stop(0.4)
    else if (audioSettings.musicOn) start()
  })
}

/** Đang phát nhạc (cho test/gỡ lỗi). */
export const isMusicPlaying = () => playing
