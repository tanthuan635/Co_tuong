// Hiệu ứng âm thanh tự sinh bằng Web Audio (không dùng file).
// Mỗi hàm nhận `delay` (giây) để phát đúng lúc quân trượt tới ô. Tắt hiệu ứng hoặc chưa có
// AudioContext (chưa có thao tác nào của người chơi) thì không làm gì. Mọi lỗi đều im lặng.
import { audio, logSound, type Buses } from './context'
import { pluckBuffer } from './pluck'
import { audioSettings } from './settings'

let noise: AudioBuffer | null = null
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (noise && noise.sampleRate === ctx.sampleRate) return noise
  const len = Math.floor(ctx.sampleRate * 0.5)
  noise = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = noise.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  return noise
}

/** Lệch ngẫu nhiên ±pct để tiếng không lặp đơn điệu. */
const jitter = (x: number, pct: number) => x * (1 + (Math.random() * 2 - 1) * pct)

/** Đường bao: tăng nhanh tới đỉnh rồi tắt theo hàm mũ. */
function envelope(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
}

/** Một cú gõ: nhiễu qua lọc bandpass + đường bao rất nhanh ("cạch" của quân gỗ). */
function knock(a: Buses, t: number, o: { freq: number; q: number; peak: number; decay: number; rate?: number }) {
  const src = a.ctx.createBufferSource()
  src.buffer = noiseBuffer(a.ctx)
  src.playbackRate.value = o.rate ?? 1
  const bp = a.ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = o.freq
  bp.Q.value = o.q
  const g = a.ctx.createGain()
  envelope(g, t, o.peak, 0.002, o.decay)
  src.connect(bp).connect(g).connect(a.sfx)
  src.start(t, Math.random() * 0.3)
  src.stop(t + o.decay + 0.05)
}

/** Tiếng "thịch" trầm của mặt bàn: sóng sin tụt cao độ nhanh. */
function thump(a: Buses, t: number, freq: number, peak: number, decay: number) {
  const osc = a.ctx.createOscillator()
  osc.frequency.setValueAtTime(freq, t)
  osc.frequency.exponentialRampToValueAtTime(freq * 0.55, t + decay)
  const g = a.ctx.createGain()
  envelope(g, t, peak, 0.003, decay)
  osc.connect(g).connect(a.sfx)
  osc.start(t)
  osc.stop(t + decay + 0.05)
}

/** Chuông/chiêng nhỏ: các họa âm không điều hoà, mỗi họa âm tắt một tốc độ. */
function bell(a: Buses, t: number, f0: number, peak: number, partials: [number, number, number][]) {
  for (const [ratio, gain, decay] of partials) {
    const osc = a.ctx.createOscillator()
    osc.frequency.value = f0 * ratio
    const g = a.ctx.createGain()
    envelope(g, t, peak * gain, 0.004, decay)
    osc.connect(g).connect(a.sfx)
    osc.start(t)
    osc.stop(t + decay + 0.1)
  }
}

/** Một nốt đàn tranh (Karplus-Strong). */
function pluck(a: Buses, t: number, freq: number, peak: number) {
  const src = a.ctx.createBufferSource()
  src.buffer = pluckBuffer(a.ctx, freq, 2.2, 0.6)
  const g = a.ctx.createGain()
  g.gain.value = peak
  src.connect(g).connect(a.sfx)
  src.start(t)
}

/** Chạy fn nếu đang bật hiệu ứng và đã có context; ghi nhật ký cho test. */
function play(name: string, delay: number, fn: (a: Buses, t: number) => void) {
  if (!audioSettings.sfxOn) return
  logSound(name)
  const a = audio()
  if (!a) return
  try {
    fn(a, a.ctx.currentTime + Math.max(0, delay))
  } catch (e) {
    // trình duyệt lỗi Web Audio: im lặng (ghi ở mức debug để dễ dò lỗi)
    console.debug('[sfx]', name, e)
  }
}

// Nốt ngũ cung (Hz)
const C4 = 261.63
const D4 = 293.66
const E4 = 329.63
const G4 = 392.0
const A4 = 440.0
const C5 = 523.25
const D5 = 587.33
const E5 = 659.26
const G5 = 783.99
const A5 = 880.0
const C6 = 1046.5

/** Đi quân: "cạch" ngắn, trầm, cao độ hơi khác mỗi lần. */
export function sfxMove(delay = 0) {
  play('move', delay, (a, t) => {
    knock(a, t, { freq: jitter(1050, 0.12), q: 3.5, peak: 0.55, decay: 0.07, rate: jitter(1, 0.1) })
    thump(a, t, jitter(165, 0.07), 0.32, 0.09)
  })
}

/** Ăn quân: va mạnh hơn, hai lớp (quân đập quân rồi chạm bàn). */
export function sfxCapture(delay = 0) {
  play('capture', delay, (a, t) => {
    knock(a, t, { freq: jitter(1500, 0.1), q: 3, peak: 0.6, decay: 0.06, rate: jitter(1.1, 0.08) })
    thump(a, t, jitter(130, 0.06), 0.42, 0.12)
    knock(a, t + 0.03, { freq: jitter(760, 0.1), q: 2.4, peak: 0.5, decay: 0.12 })
    thump(a, t + 0.03, jitter(95, 0.06), 0.3, 0.15)
  })
}

/** Chiếu tướng: chiêng nhỏ, ngân khoảng một giây. */
export function sfxCheck(delay = 0) {
  play('check', delay, (a, t) => {
    bell(a, t, 392, 0.2, [
      [1, 1, 1.3],
      [2.0, 0.3, 0.8],
      [2.76, 0.45, 0.7],
      [5.4, 0.18, 0.35],
      [8.93, 0.07, 0.2],
    ])
    // hai nốt rất gần nhau tạo tiếng "rung" như chiêng
    bell(a, t, 196, 0.1, [
      [1, 1, 1.6],
      [1.012, 0.8, 1.6],
    ])
  })
}

/** Thắng: chuỗi nốt ngũ cung đi lên. */
export function sfxWin(delay = 0) {
  play('win', delay, (a, t) => {
    ;[C5, D5, E5, G5, A5, C6].forEach((f, i) => pluck(a, t + i * 0.11, f, i === 5 ? 0.42 : 0.32))
  })
}

/** Thua: các nốt trầm đi xuống, chậm. */
export function sfxLose(delay = 0) {
  play('lose', delay, (a, t) => {
    ;[G4, E4, D4, C4].forEach((f, i) => pluck(a, t + i * 0.3, f / 2, 0.4 - i * 0.04))
  })
}

/** Hoà: hai nốt trung tính (quãng năm). */
export function sfxDraw(delay = 0) {
  play('draw', delay, (a, t) => {
    pluck(a, t, D4, 0.34)
    pluck(a, t + 0.32, A4, 0.3)
  })
}

/** Mở khoá cấp mới: leng keng vui (chuông cao, đi lên nhanh). */
export function sfxUnlock(delay = 0) {
  play('unlock', delay, (a, t) => {
    ;[E5 * 2, G5 * 2, C6 * 2, E5 * 4].forEach((f, i) =>
      bell(a, t + i * 0.075, f, 0.11, [
        [1, 1, 0.5],
        [2.4, 0.25, 0.2],
      ]),
    )
    bell(a, t + 0.32, C6 * 2, 0.08, [
      [1, 1, 0.9],
      [3.01, 0.2, 0.4],
    ])
  })
}

/** Bấm nút ở sảnh: "tách" rất nhẹ. */
export function sfxClick(delay = 0) {
  play('click', delay, (a, t) => {
    knock(a, t, { freq: jitter(2600, 0.08), q: 5, peak: 0.12, decay: 0.02 })
  })
}

/** Áp âm lượng hiệu ứng lên bus (gọi khi đổi cài đặt). */
export function applySfxVolume() {
  const a = audio()
  if (!a) return
  try {
    a.sfx.gain.setTargetAtTime(audioSettings.sfxVolume, a.ctx.currentTime, 0.03)
  } catch {
    // bỏ qua
  }
}
