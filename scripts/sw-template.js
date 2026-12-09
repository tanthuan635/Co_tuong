/* Service worker của Cờ Tướng (tự viết, không dùng thư viện).
 * File dist/sw.js được sinh ra lúc build từ file này (xem plugin trong vite.config.ts):
 * __VERSION__ là mã băm nội dung bản build, __PRECACHE__ là danh sách mọi file của bản build.
 *
 * - Cài đặt: tải trước toàn bộ app + engine Fairy-Stockfish vào cache riêng của phiên bản.
 * - Không tự skipWaiting: bản mới chờ tới khi người chơi bấm "tải lại" (trang gửi 'SKIP_WAITING').
 * - Mọi response trả về đều được gắn lại header COOP/COEP để trang và worker vẫn
 *   crossOriginIsolated khi chạy offline từ cache (cần cho SharedArrayBuffer của cấp 5).
 */
const VERSION = '__VERSION__'
const PRECACHE = __PRECACHE__
const CACHE = 'cotuong-' + VERSION
const ISOLATION = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })))),
  )
})

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('cotuong-') && key !== CACHE) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  )
})

/** Gắn header cách ly (và MIME wasm); luôn tạo Response mới nên không bị cờ "redirected". */
function withIsolation(res, url) {
  if (res.type === 'opaque' || res.type === 'opaqueredirect' || res.type === 'error') return res
  const headers = new Headers(res.headers)
  for (const [k, v] of Object.entries(ISOLATION)) headers.set(k, v)
  if (url.pathname.endsWith('.wasm')) headers.set('Content-Type', 'application/wasm')
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers })
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin || url.pathname === '/sw.js') return

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      // Trang: luôn dùng index.html đã cache (app một trang). Engine: bỏ qua ?w=n của các luồng con.
      // ignoreVary: server có thể trả "Vary: Origin"; thẻ <script crossorigin>/<link crossorigin> gửi kèm
      // header Origin còn lúc precache thì không, nếu xét Vary sẽ không khớp và rơi ra mạng (offline thì hỏng).
      const cached =
        req.mode === 'navigate'
          ? await cache.match('/', { ignoreVary: true })
          : await cache.match(req, { ignoreSearch: url.pathname.startsWith('/engine/'), ignoreVary: true })
      if (cached) return withIsolation(cached, url)
      try {
        return withIsolation(await fetch(req), url)
      } catch (err) {
        if (req.mode === 'navigate') {
          const shell = await cache.match('/', { ignoreVary: true })
          if (shell) return withIsolation(shell, url)
        }
        throw err
      }
    })(),
  )
})
