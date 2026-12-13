// Đăng ký service worker (chỉ bản build) và báo khi có phiên bản mới.
// Không bao giờ tự tải lại trang: chỉ tải lại khi người chơi bấm vào thông báo (applyUpdate).
import { ref } from 'vue'

/** true khi bản mới đã tải xong và đang chờ người chơi bấm "tải lại". */
export const updateReady = ref(false)

let waiting: ServiceWorker | null = null
let reloadOnChange = false

function markWaiting(worker: ServiceWorker) {
  waiting = worker
  updateReady.value = true
}

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return

  // Chỉ reload khi chính người chơi yêu cầu (lần cài đầu tiên cũng phát controllerchange, phải bỏ qua)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadOnChange) window.location.reload()
  })

  window.addEventListener('load', async () => {
    try {
      // updateViaCache 'none': mỗi lần kiểm tra cập nhật đều tải sw.js mới từ server, không lấy từ HTTP cache
      const reg = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      // Chưa có worker nào active => lần cài này là lần đầu, không phải bản cập nhật.
      // (WebKit báo 'installed' sau khi clients.claim() đã gán controller, nên không dựa vào controller được;
      // cũng không dựa vào controller lúc tải trang vì Shift+F5 bỏ qua service worker dù đã cài.)
      let firstInstall = !reg.active
      // Đã có bản mới chờ sẵn từ lần trước
      if (reg.waiting && navigator.serviceWorker.controller) markWaiting(reg.waiting)
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing
        if (!worker) return
        worker.addEventListener('statechange', () => {
          // "installed" khi đang có controller = bản cập nhật (không phải lần cài đầu)
          if (worker.state !== 'installed') return
          if (firstInstall) {
            firstInstall = false
            return
          }
          if (navigator.serviceWorker.controller) markWaiting(reg.waiting ?? worker)
        })
      })
      // Kiểm tra bản mới khi quay lại tab và định kỳ 30 phút
      const check = () => reg.update().catch(() => {})
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
      })
      window.setInterval(check, 30 * 60 * 1000)
    } catch {
      // Không đăng ký được (trình duyệt chặn...): game vẫn chạy bình thường, chỉ không có offline
    }
  })
}

/** Người chơi bấm "tải lại": kích hoạt bản mới rồi reload khi nó nắm quyền điều khiển trang. */
export function applyUpdate(): void {
  if (!waiting) {
    window.location.reload()
    return
  }
  reloadOnChange = true
  waiting.postMessage('SKIP_WAITING')
}
