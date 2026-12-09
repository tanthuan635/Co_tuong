import { describe, expect, it } from 'vitest'
import { DISMISS_DAYS, detectIOS, isSnoozed, parseDismissedAt, shouldShowInstall } from './install'

const DAY = 24 * 60 * 60 * 1000
const NOW = 1_800_000_000_000

describe('Nhận diện iOS', () => {
  it('iPhone / iPad cũ theo user agent', () => {
    expect(detectIOS('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 'iPhone', 5)).toBe(true)
    expect(detectIOS('Mozilla/5.0 (iPad; CPU OS 12_0 like Mac OS X)', 'iPad', 5)).toBe(true)
  })
  it('iPadOS 13+ giả làm Mac nhưng có cảm ứng', () => {
    expect(detectIOS('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5)).toBe(true)
  })
  it('Mac thật và Android không phải iOS', () => {
    expect(detectIOS('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0)).toBe(false)
    expect(detectIOS('Mozilla/5.0 (Linux; Android 14; Pixel 8)', 'Linux armv8l', 5)).toBe(false)
  })
})

describe('Để sau 7 ngày', () => {
  it('đọc giá trị đã lưu, sai định dạng thì bỏ qua', () => {
    expect(parseDismissedAt(String(NOW))).toBe(NOW)
    expect(parseDismissedAt(null)).toBeNull()
    expect(parseDismissedAt('abc')).toBeNull()
    expect(parseDismissedAt('-5')).toBeNull()
  })
  it('ẩn trong 7 ngày, ngày thứ 7 trở đi hiện lại', () => {
    expect(isSnoozed(NOW, NOW + 1)).toBe(true)
    expect(isSnoozed(NOW, NOW + (DISMISS_DAYS * DAY - 1))).toBe(true)
    expect(isSnoozed(NOW, NOW + DISMISS_DAYS * DAY)).toBe(false)
    expect(isSnoozed(null, NOW)).toBe(false)
  })
  it('giờ máy bị chỉnh lùi về trước lúc bấm thì không ẩn mãi', () => {
    expect(isSnoozed(NOW, NOW - DAY)).toBe(false)
  })
})

describe('Khi nào hiện nút cài', () => {
  const base = { standalone: false, canPrompt: false, isIOS: false, dismissedAt: null, now: NOW }
  it('Chrome/Android có beforeinstallprompt thì hiện', () => {
    expect(shouldShowInstall({ ...base, canPrompt: true })).toBe(true)
  })
  it('iOS luôn hiện (để mở hướng dẫn)', () => {
    expect(shouldShowInstall({ ...base, isIOS: true })).toBe(true)
  })
  it('không hỗ trợ cài và không phải iOS thì ẩn', () => {
    expect(shouldShowInstall(base)).toBe(false)
  })
  it('đang chạy như app thì ẩn', () => {
    expect(shouldShowInstall({ ...base, canPrompt: true, isIOS: true, standalone: true })).toBe(false)
  })
  it('vừa bấm Để sau thì ẩn', () => {
    expect(shouldShowInstall({ ...base, isIOS: true, dismissedAt: NOW - DAY })).toBe(false)
    expect(shouldShowInstall({ ...base, isIOS: true, dismissedAt: NOW - 8 * DAY })).toBe(true)
  })
})
