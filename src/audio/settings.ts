// Cài đặt âm thanh: bật/tắt và âm lượng của hiệu ứng, nhạc nền. Lưu localStorage (try/catch).
// Mặc định: bật hiệu ứng, tắt nhạc.
import { reactive, watch } from 'vue'

export interface AudioSettings {
  sfxOn: boolean
  /** 0..1 */
  sfxVolume: number
  musicOn: boolean
  /** 0..1 */
  musicVolume: number
}

export const AUDIO_KEY = 'co-tuong:audio:v1'
export const DEFAULT_AUDIO: AudioSettings = { sfxOn: true, sfxVolume: 0.8, musicOn: false, musicVolume: 0.5 }

const vol = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback

/** Đọc chuỗi đã lưu; thiếu hoặc sai kiểu thì dùng mặc định cho từng trường. */
export function parseAudioSettings(raw: string | null): AudioSettings {
  if (!raw) return { ...DEFAULT_AUDIO }
  try {
    const v = JSON.parse(raw) as Partial<Record<keyof AudioSettings, unknown>> | null
    if (!v || typeof v !== 'object') return { ...DEFAULT_AUDIO }
    return {
      sfxOn: typeof v.sfxOn === 'boolean' ? v.sfxOn : DEFAULT_AUDIO.sfxOn,
      sfxVolume: vol(v.sfxVolume, DEFAULT_AUDIO.sfxVolume),
      musicOn: typeof v.musicOn === 'boolean' ? v.musicOn : DEFAULT_AUDIO.musicOn,
      musicVolume: vol(v.musicVolume, DEFAULT_AUDIO.musicVolume),
    }
  } catch {
    return { ...DEFAULT_AUDIO }
  }
}

function load(): AudioSettings {
  try {
    return parseAudioSettings(globalThis.localStorage?.getItem(AUDIO_KEY) ?? null)
  } catch {
    return { ...DEFAULT_AUDIO }
  }
}

/** Trạng thái dùng chung (component đọc/ghi trực tiếp), tự lưu khi đổi. */
export const audioSettings = reactive<AudioSettings>(load())

watch(
  () => ({ ...audioSettings }),
  (s) => {
    try {
      globalThis.localStorage?.setItem(AUDIO_KEY, JSON.stringify(s))
    } catch {
      // không lưu được thì thôi
    }
  },
)
