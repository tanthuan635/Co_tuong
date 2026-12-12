// Một AudioContext dùng chung cho cả hiệu ứng và nhạc nền.
// Chỉ tạo/resume sau thao tác đầu tiên của người chơi (chính sách autoplay, nhất là iOS Safari).
// Mọi lỗi đều nuốt: trình duyệt không hỗ trợ thì game vẫn chạy, chỉ im lặng.

let ctx: AudioContext | null = null
let sfxBus: GainNode | null = null
let musicBus: GainNode | null = null
const readyListeners: ((ctx: AudioContext) => void)[] = []

export interface Buses {
  ctx: AudioContext
  /** Bus hiệu ứng (âm lượng hiệu ứng). */
  sfx: GainNode
  /** Bus nhạc nền (âm lượng nhạc). */
  music: GainNode
}

/** Context đã sẵn sàng (đã có thao tác của người chơi), hoặc null. */
export function audio(): Buses | null {
  if (!ctx || !sfxBus || !musicBus || ctx.state === 'closed') return null
  return { ctx, sfx: sfxBus, music: musicBus }
}

/** Gọi trong một thao tác của người chơi (bấm, chạm, phím). */
export function unlockAudio(): void {
  try {
    if (!ctx) {
      const w = window as Window & { webkitAudioContext?: typeof AudioContext }
      const AC = window.AudioContext ?? w.webkitAudioContext
      if (!AC) return
      const c = new AC({ latencyHint: 'interactive' })
      // Nén nhẹ ở cuối chuỗi để các tiếng chồng lên nhau không bị chói
      const comp = c.createDynamicsCompressor()
      comp.threshold.value = -16
      comp.knee.value = 12
      comp.ratio.value = 3.5
      comp.attack.value = 0.003
      comp.release.value = 0.25
      const master = c.createGain()
      master.gain.value = 0.9
      sfxBus = c.createGain()
      musicBus = c.createGain()
      sfxBus.connect(comp)
      musicBus.connect(comp)
      comp.connect(master)
      master.connect(c.destination)
      // iOS: phát một buffer im lặng ngay trong thao tác để "mở khoá" âm thanh
      const silent = c.createBufferSource()
      silent.buffer = c.createBuffer(1, 1, 22050)
      silent.connect(c.destination)
      silent.start(0)
      ctx = c
      for (const fn of readyListeners) {
        try {
          fn(c)
        } catch {
          // bỏ qua
        }
      }
    }
    // iOS có thể tự tạm dừng context (cuộc gọi, chuyển app): mỗi thao tác đều thử resume
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
  } catch {
    ctx = null
    sfxBus = null
    musicBus = null
  }
}

/** Gọi fn khi context sẵn sàng (ngay lập tức nếu đã sẵn sàng). */
export function onAudioReady(fn: (ctx: AudioContext) => void): void {
  if (ctx) fn(ctx)
  else readyListeners.push(fn)
}

/** Lắng nghe thao tác đầu tiên (và các lần sau, để resume) trên toàn trang. */
export function installAudioUnlock(): void {
  if (typeof window === 'undefined') return
  const handler = () => unlockAudio()
  for (const ev of ['pointerdown', 'keydown', 'touchend'] as const) {
    window.addEventListener(ev, handler, { capture: true, passive: true })
  }
}

/** Nhật ký cho test e2e: test đặt window.__coTuongAudioLog = [] trước khi tải trang. */
export function logSound(name: string): void {
  const log = (globalThis as { __coTuongAudioLog?: unknown }).__coTuongAudioLog
  if (Array.isArray(log)) log.push(name)
}
