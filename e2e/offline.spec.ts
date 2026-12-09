// PWA: manifest hợp lệ, service worker cài được, và chơi được khi mất mạng.
// Quan trọng: khi trang lấy từ cache của service worker, crossOriginIsolated vẫn phải true
// (service worker gắn lại header COOP/COEP), nếu không cấp 5 (Fairy-Stockfish đa luồng) sẽ hỏng.
import { expect, test } from '@playwright/test'

test('manifest và icon hợp lệ', async ({ page, request }) => {
  await page.goto('/')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(href).toBeTruthy()
  const res = await request.get(href!)
  expect(res.ok()).toBe(true)
  const m = await res.json()
  expect(m.name).toBe('Cờ Tướng')
  expect(m.short_name).toBe('Cờ Tướng')
  expect(m.display).toBe('standalone')
  expect(m.start_url).toBe('/')
  const sizes = m.icons.map((i: { sizes: string; purpose?: string }) => `${i.sizes}:${i.purpose ?? 'any'}`)
  expect(sizes).toEqual(expect.arrayContaining(['192x192:any', '512x512:any', '512x512:maskable']))
  for (const icon of m.icons) {
    const r = await request.get(icon.src)
    expect(r.ok(), icon.src).toBe(true)
    expect(r.headers()['content-type']).toContain('image/png')
  }
  expect((await request.get('/icons/apple-touch-icon.png')).ok()).toBe(true)
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes')
})

test('offline: trang vẫn mở, vẫn cross-origin isolated, cấp 1 chơi được', async ({ page, context }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  // Lần tải đầu (có mạng): service worker cài và precache toàn bộ app + engine
  await page.goto('/')
  const state = await page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state)
  expect(['activating', 'activated']).toContain(state)
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const keys = await caches.keys()
        const cache = await caches.open(keys.find((k) => k.startsWith('cotuong-'))!)
        return !!(await cache.match('/engine/stockfish.wasm'))
      }),
    )
    .toBe(true)

  // Mất mạng rồi tải lại trang
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('.lobby')).toBeVisible()
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true)
  expect(await page.evaluate(() => typeof SharedArrayBuffer)).toBe('function')

  // Chuyển tiến độ chạy hoàn toàn trên máy: mở hộp, nhập mã cấp 3 (CT-32UR-G56K = cấp 3, đối thủ cấp 1, cầm Đỏ) khi đang offline
  await page.locator('.transfer-inline:visible, .transfer-corner:visible').first().click()
  await expect(page.locator('.code')).toHaveText(/^CT-/)
  await page.fill('#progress-code-input', 'CT-32UR-G56K')
  await page.getByRole('button', { name: 'Nhập', exact: true }).click()
  await expect(page.locator('#progress-code-msg')).toHaveText('Đã mở khoá tới cấp 3.')
  await page.getByRole('button', { name: 'Đóng' }).click()
  await expect(page.getByRole('dialog', { name: 'Chuyển tiến độ' })).toBeHidden()

  // Chơi cấp 1 (mặc định khi mới vào): đi Pháo 2 bình 5, chờ máy trả lời
  await page.getByRole('button', { name: /Chơi ngay/i }).click()
  await expect(page.locator('.game-header')).toContainText('Cấp 1')
  await page.locator('[data-square="7,7"]').click()
  await page.locator('[data-square="7,4"]').click()
  await expect
    .poll(() =>
      page.locator('.move-list td').evaluateAll((tds) => tds.filter((td) => td.textContent!.trim() !== '').length),
    )
    .toBeGreaterThanOrEqual(2)

  console.log(`[${testInfo.project.name}] offline: crossOriginIsolated = true, cấp 1 đã trả lời · lỗi: ${errors.length ? errors.join(' | ') : 'không có'}`)
  expect(errors).toEqual([])
  await context.setOffline(false)
})
