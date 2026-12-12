import { describe, expect, it } from 'vitest'
import { DEFAULT_AUDIO, parseAudioSettings } from './settings'

describe('Cài đặt âm thanh', () => {
  it('mặc định: bật hiệu ứng, tắt nhạc', () => {
    expect(parseAudioSettings(null)).toEqual(DEFAULT_AUDIO)
    expect(DEFAULT_AUDIO.sfxOn).toBe(true)
    expect(DEFAULT_AUDIO.musicOn).toBe(false)
  })
  it('đọc lại giá trị đã lưu', () => {
    const s = { sfxOn: false, sfxVolume: 0.3, musicOn: true, musicVolume: 0.9 }
    expect(parseAudioSettings(JSON.stringify(s))).toEqual(s)
  })
  it('âm lượng ngoài 0..1 bị kẹp lại, sai kiểu thì dùng mặc định từng trường', () => {
    expect(parseAudioSettings(JSON.stringify({ sfxVolume: 5, musicVolume: -1, sfxOn: 'yes' }))).toEqual({
      ...DEFAULT_AUDIO,
      sfxVolume: 1,
      musicVolume: 0,
    })
  })
  it('dữ liệu hỏng không làm crash', () => {
    for (const raw of ['{', 'null', '42', '"abc"', '[]']) expect(() => parseAudioSettings(raw)).not.toThrow()
    expect(parseAudioSettings('{')).toEqual(DEFAULT_AUDIO)
  })
})
