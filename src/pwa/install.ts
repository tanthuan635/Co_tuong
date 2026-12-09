// Nút "Thêm vào màn hình chính".
// - Chrome/Edge/Android: giữ lại sự kiện beforeinstallprompt, bấm nút thì gọi prompt() của trình duyệt.
// - iPhone/iPad: không có API cài, bấm nút thì mở hộp hướng dẫn (Chia sẻ -> Thêm vào MH chính).
// - Đang chạy như app (standalone) hoặc trình duyệt không hỗ trợ cài: ẩn nút.
// - "Để sau": nhớ thời điểm trong localStorage, 7 ngày sau mới hiện lại.
import { computed, ref } from 'vue'

export const DISMISS_KEY = 'co-tuong:install-dismissed:v1'
export const DISMISS_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000

// ---- Hàm thuần (có test) ----

/** iPhone, iPod, iPad (iPadOS 13+ báo là "MacIntel" nhưng có cảm ứng). */
export function detectIOS(userAgent: string, platform: string, maxTouchPoints: number): boolean {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return true
  return platform === 'MacIntel' && maxTouchPoints > 1
}

/** Đọc thời điểm bấm "Để sau" đã lưu (ms), sai định dạng thì coi như chưa bấm. */
export function parseDismissedAt(raw: string | null): number | null {
  if (!raw) return null
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Còn trong 7 ngày kể từ lần bấm "Để sau". */
export function isSnoozed(dismissedAt: number | null, now: number): boolean {
  return dismissedAt !== null && now >= dismissedAt && now - dismissedAt < DISMISS_DAYS * DAY_MS
}

export function shouldShowInstall(o: {
  standalone: boolean
  canPrompt: boolean
  isIOS: boolean
  dismissedAt: number | null
  now: number
}): boolean {
  if (o.standalone) return false
  if (!o.canPrompt && !o.isIOS) return false
  return !isSnoozed(o.dismissedAt, o.now)
}

// ---- Trạng thái trên trình duyệt ----

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: BeforeInstallPromptEvent | null = null
const canPrompt = ref(false)
const dismissedAt = ref<number | null>(null)
const standalone = ref(false)
const isIOS = ref(false)

function readDismissed(): number | null {
  try {
    return parseDismissedAt(localStorage.getItem(DISMISS_KEY))
  } catch {
    return null
  }
}

/** Gọi sớm (trong main.ts) để không lỡ sự kiện beforeinstallprompt. */
export function initInstall(): void {
  if (typeof window === 'undefined') return
  const nav = navigator as Navigator & { standalone?: boolean }
  standalone.value = window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true
  isIOS.value = detectIOS(nav.userAgent, nav.platform ?? '', nav.maxTouchPoints ?? 0)
  dismissedAt.value = readDismissed()
  window.addEventListener('beforeinstallprompt', (e) => {
    // Chặn thanh cài mặc định của Chrome; hiện nút của mình ở sảnh
    e.preventDefault()
    deferred = e as BeforeInstallPromptEvent
    canPrompt.value = true
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    canPrompt.value = false
    standalone.value = true
  })
}

export const installVisible = computed(() =>
  shouldShowInstall({
    standalone: standalone.value,
    canPrompt: canPrompt.value,
    isIOS: isIOS.value,
    dismissedAt: dismissedAt.value,
    now: Date.now(),
  }),
)

/** 'prompted' nếu đã mở hộp cài của trình duyệt, 'ios-guide' nếu cần hiện hướng dẫn iOS. */
export async function requestInstall(): Promise<'prompted' | 'ios-guide' | 'unavailable'> {
  if (deferred) {
    const ev = deferred
    // Mỗi sự kiện chỉ prompt được một lần
    deferred = null
    canPrompt.value = false
    await ev.prompt()
    await ev.userChoice.catch(() => null)
    return 'prompted'
  }
  return isIOS.value ? 'ios-guide' : 'unavailable'
}

export function snoozeInstall(now: number = Date.now()): void {
  dismissedAt.value = now
  try {
    localStorage.setItem(DISMISS_KEY, String(now))
  } catch {
    // localStorage bị chặn (chế độ riêng tư...): chỉ ẩn trong phiên này
  }
}
