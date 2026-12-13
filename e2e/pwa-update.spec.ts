// Cập nhật PWA: build bản A, cài; build bản B có thay đổi; mở lại trang => hiện "Có phiên bản mới",
// bấm vào thì trang chạy bản B. Đồng thời kiểm tra sw.js đổi theo nội dung bản build (băm nội dung),
// cùng nội dung thì không đổi, và không phụ thuộc version trong package.json.
//
// Test tự build 3 bản vào thư mục tạm và tự chạy một server tĩnh (có COOP/COEP) trên một địa chỉ cố định,
// đổi thư mục phục vụ từ A sang B giữa chừng. Bỏ qua khi chạy với BASE_URL (bản thật trên mạng).
import { execSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { expect, test } from '@playwright/test'

test.skip(!!process.env.BASE_URL?.trim(), 'Cần build tại máy, không chạy với BASE_URL')
test.describe.configure({ timeout: 300_000 })

const PORT = 4193
const ORIGIN = `http://localhost:${PORT}`
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
}

let root = ''
const dirs = { A: '', A2: '', B: '' }
let serving = ''
let server: Server

function build(outDir: string, mark: string) {
  execSync(`npx vite build --outDir "${outDir}" --emptyOutDir`, {
    env: { ...process.env, CO_TUONG_BUILD_MARK: mark },
    stdio: 'pipe',
  })
}
const swVersion = (dir: string) => /const VERSION = "([0-9a-f]+)"/.exec(readFileSync(join(dir, 'sw.js'), 'utf8'))![1]!

test.beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'co-tuong-pwa-'))
  dirs.A = join(root, 'A')
  dirs.A2 = join(root, 'A2')
  dirs.B = join(root, 'B')
  build(dirs.A, 'A')
  build(dirs.A2, 'A')
  build(dirs.B, 'B')
  serving = dirs.A
  server = createServer((req, res) => {
    let path = decodeURIComponent(new URL(req.url!, ORIGIN).pathname)
    if (path === '/') path = '/index.html'
    let file = normalize(join(serving, path))
    if (!file.startsWith(serving)) file = join(serving, 'index.html')
    try {
      if (!statSync(file).isFile()) throw new Error()
    } catch {
      file = join(serving, 'index.html')
    }
    res.writeHead(200, {
      'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
      'Cache-Control': 'no-cache',
    })
    res.end(readFileSync(file))
  })
  await new Promise<void>((r) => server.listen(PORT, r))
})

test.afterAll(async () => {
  await new Promise<void>((r) => (server ? server.close(() => r()) : r()))
  if (root) rmSync(root, { recursive: true, force: true })
})

test('sw.js đổi theo nội dung bản build, không theo package.json', () => {
  const [a, a2, b] = [swVersion(dirs.A), swVersion(dirs.A2), swVersion(dirs.B)]
  // Cùng nội dung => cùng phiên bản (không báo cập nhật giả); khác nội dung => khác
  expect(a).toBe(a2)
  expect(a).not.toBe(b)
  expect(readFileSync(join(dirs.A, 'sw.js'), 'utf8')).not.toBe(readFileSync(join(dirs.B, 'sw.js'), 'utf8'))
  // Phiên bản không lấy từ package.json
  const pkgVersion = JSON.parse(readFileSync('package.json', 'utf8')).version as string
  expect(readFileSync(join(dirs.A, 'sw.js'), 'utf8')).not.toContain(pkgVersion)
})

test('cài bản A, lên bản B: hiện "Có phiên bản mới", bấm vào thì chạy bản B', async ({ page }, testInfo) => {
  const [vA, vB] = [swVersion(dirs.A), swVersion(dirs.B)]
  const mark = () => page.locator('meta[name="co-tuong-build-mark"]').getAttribute('content')
  const cacheKeys = () => page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith('cotuong-')).sort())
  const toast = page.getByRole('button', { name: /Có phiên bản mới, bấm để tải lại/ })

  // Lần đầu: cài bản A, không có thông báo cập nhật
  serving = dirs.A
  await page.goto(ORIGIN)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await expect.poll(cacheKeys).toEqual([`cotuong-${vA}`])
  expect(await mark()).toBe('A')
  await page.waitForTimeout(1500)
  await expect(toast).toHaveCount(0)

  // Server chuyển sang bản B; mở lại trang: vẫn chạy A (từ cache) nhưng báo có bản mới
  serving = dirs.B
  await page.reload()
  expect(await mark()).toBe('A')
  await expect(toast).toBeVisible({ timeout: 30_000 })

  // Bấm thông báo: trang tải lại và chạy bản B, cache cũ bị xoá
  await Promise.all([page.waitForEvent('load'), toast.click()])
  await expect.poll(mark, { timeout: 15_000 }).toBe('B')
  await expect.poll(cacheKeys).toEqual([`cotuong-${vB}`])
  await expect(toast).toHaveCount(0)
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true)
  console.log(`[${testInfo.project.name}] cập nhật PWA: ${vA} -> ${vB}`)
})
