// Tiếng gảy dây kiểu đàn tranh bằng thuật toán Karplus-Strong, dựng sẵn thành AudioBuffer cho từng nốt
// (tính một lần rồi cache), dùng chung cho nhạc nền và các đoạn nhạc ngắn (thắng/thua/hoà).

const cache = new Map<string, AudioBuffer>()

/**
 * Dây dài N = sampleRate / f mẫu, kích bằng một đoạn nhiễu đã làm mềm, mỗi vòng lấy trung bình hai mẫu
 * liền nhau (lọc thông thấp) và nhân hệ số tắt dần. Nốt cao tắt nhanh hơn, giống dây thật.
 */
export function pluckBuffer(ctx: BaseAudioContext, freq: number, seconds = 2.6, brightness = 0.55): AudioBuffer {
  const key = `${ctx.sampleRate}:${freq.toFixed(2)}:${seconds}:${brightness}`
  const hit = cache.get(key)
  if (hit) return hit
  const sr = ctx.sampleRate
  const N = Math.max(2, Math.round(sr / freq))
  const len = Math.floor(sr * seconds)
  const buf = ctx.createBuffer(1, len, sr)
  const y = buf.getChannelData(0)
  // Kích dây: nhiễu trắng qua lọc thông thấp một cực (brightness càng cao càng sáng tiếng)
  let prev = 0
  for (let i = 0; i < N && i < len; i++) {
    prev += brightness * (Math.random() * 2 - 1 - prev)
    y[i] = prev
  }
  // Hệ số tắt dần theo cao độ: khoảng 2 giây ở nốt trầm, ngắn hơn ở nốt cao
  const decay = Math.min(0.9995, 1 - freq / 120000)
  for (let i = N; i < len; i++) y[i] = decay * 0.5 * (y[i - N]! + y[i - N + 1]!)
  // Chuẩn hoá và làm mờ đuôi để không bị "click" khi hết buffer
  let peak = 0
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(y[i]!))
  const scale = peak > 0 ? 0.9 / peak : 1
  const fade = Math.floor(sr * 0.05)
  for (let i = 0; i < len; i++) {
    const tail = i > len - fade ? (len - i) / fade : 1
    y[i] = y[i]! * scale * tail
  }
  cache.set(key, buf)
  return buf
}
