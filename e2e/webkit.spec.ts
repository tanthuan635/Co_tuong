// Kiểm tra bản build trên WebKit: môi trường (cross-origin isolation, WASM SIMD, localStorage)
// và chơi thử cấp 5. Nếu cấp 5 không chạy được trên trình duyệt này thì phải hiện thông báo
// lỗi kèm nút chuyển sang cấp 4, và cấp 4 phải đi được nước.
import { expect, test, type Page } from '@playwright/test'

/** Khoá localStorage của tiến độ mở khoá cấp độ (xem src/progress.ts). */
const PROGRESS_KEY = 'co-tuong:progress:v1'

/** Lỗi console / lỗi JS không bắt được trong suốt lần chạy. */
function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`)
  })
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  return errors
}

/** Đi một nước bằng cách bấm ô xuất phát rồi ô đích (toạ độ board[row][col]). */
async function playMove(page: Page, from: [number, number], to: [number, number]) {
  await page.locator(`[data-square="${from[0]},${from[1]}"]`).click()
  await page.locator(`[data-square="${to[0]},${to[1]}"]`).click()
}

/** Số nửa nước đang hiện trong lịch sử. */
async function plies(page: Page): Promise<number> {
  return page.locator('.move-list td').evaluateAll((tds) => tds.filter((td) => td.textContent!.trim() !== '').length)
}

test('môi trường WebKit và chơi với cấp 5', async ({ page, baseURL }, testInfo) => {
  console.log(`\n[${testInfo.project.name}] trang: ${baseURL}`)
  const errors = collectErrors(page)
  // Mở sẵn cả 5 cấp trước khi trang chạy, để test được cấp 5 (người mới chỉ có cấp 1)
  await page.addInitScript((key) => localStorage.setItem(key, JSON.stringify({ maxUnlockedLevel: 5 })), PROGRESS_KEY)
  await page.goto('/')

  const env = await page.evaluate(() => {
    const simdProbe = new Uint8Array([
      0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11,
    ])
    let simd = false
    try {
      simd = WebAssembly.validate(simdProbe)
    } catch {
      simd = false
    }
    let storage = false
    try {
      localStorage.setItem('webkit-test', 'ok')
      storage = localStorage.getItem('webkit-test') === 'ok'
      localStorage.removeItem('webkit-test')
    } catch {
      storage = false
    }
    return {
      userAgent: navigator.userAgent,
      viewport: `${innerWidth}x${innerHeight}`,
      crossOriginIsolated: globalThis.crossOriginIsolated === true,
      sharedArrayBuffer: typeof SharedArrayBuffer !== 'undefined',
      wasmSimd: simd,
      localStorage: storage,
      hardwareConcurrency: navigator.hardwareConcurrency,
    }
  })
  console.log(`\n[${testInfo.project.name}] môi trường:`, JSON.stringify(env, null, 2))
  expect(env.localStorage, 'localStorage phải lưu/đọc được').toBe(true)
  expect(env.crossOriginIsolated, 'trang phải có cross-origin isolation (COOP/COEP)').toBe(true)

  // Sảnh: chơi với máy, cấp 5, cầm Đỏ
  await expect(page.locator('.lobby')).toBeVisible()
  await page.getByRole('radio', { name: 'Chơi với máy' }).click()
  await page.locator('.tile', { hasText: 'Trùm' }).click()
  await expect(page.locator('.level-desc-box')).toContainText('Cấp 5')
  await page.getByRole('radio', { name: /^Đỏ/ }).click()
  await page.getByRole('button', { name: /Chơi ngay/i }).click()
  await expect(page.locator('.game-header')).toContainText('Cấp 5')

  // Chờ engine tải xong hoặc báo lỗi
  const status = page.locator('.status')
  await expect(status).not.toContainText('Đang tải engine', { timeout: 60_000 })
  const errorBox = page.locator('.error')

  let path: 'fairy' | 'fallback-level-4'
  if (await errorBox.isVisible()) {
    // Cấp 5 không chạy được: phải có thông báo rõ ràng + nút chuyển cấp 4
    path = 'fallback-level-4'
    console.log(`[${testInfo.project.name}] cấp 5 không chạy được:`, (await errorBox.textContent())?.trim())
    await expect(errorBox).toContainText('Không dùng được cấp 5')
    const switchBtn = page.getByRole('button', { name: 'Chuyển sang cấp 4' })
    await expect(switchBtn).toBeVisible()
    await switchBtn.click()
    await expect(page.locator('.game-header')).toContainText('Cấp 4')
  } else {
    path = 'fairy'
  }

  // Đi Pháo 2 bình 5 (h3e3) và chờ máy đi lại
  await playMove(page, [7, 7], [7, 4])
  await expect.poll(() => plies(page), { timeout: 30_000, message: 'máy phải đi lại một nước' }).toBe(2)
  const history = (await page.locator('.move-list tr').first().textContent())?.replace(/\s+/g, ' ').trim()
  const info = (await page.locator('.info').textContent())?.replace(/\s+/g, ' ').trim()
  console.log(`[${testInfo.project.name}] đường chạy: ${path} · lịch sử: ${history} · ${info}`)
  await expect(page.locator('.move-list')).toContainText('Pháo 2 bình 5')

  // Lỗi đã được hiển thị cho người chơi ở đường fallback không tính là lỗi console bất ngờ;
  // ngoài ra không được có lỗi nào.
  const unexpected = errors.filter((e) => !(path === 'fallback-level-4' && /SharedArrayBuffer|cross-origin/i.test(e)))
  console.log(`[${testInfo.project.name}] lỗi console: ${unexpected.length ? unexpected.join(' | ') : 'không có'}`)
  expect(unexpected, 'không được có lỗi trong console').toEqual([])
})

test('người mới vào: chỉ cấp 1 mở, cấp 2–5 bị khoá', async ({ page }, testInfo) => {
  const errors = collectErrors(page)
  await page.goto('/')
  await expect(page.locator('.lobby')).toBeVisible()
  await page.getByRole('radio', { name: 'Chơi với máy' }).click()

  const tiles = page.locator('.tile')
  await expect(tiles).toHaveCount(5)
  await expect(tiles.nth(0)).toBeEnabled()
  await expect(tiles.nth(0)).toHaveAttribute('aria-checked', 'true')
  for (let lv = 2; lv <= 5; lv++) {
    const tile = tiles.nth(lv - 1)
    await expect(tile).toBeDisabled()
    await expect(tile).toHaveClass(/locked/)
    await expect(tile).toContainText(`Thắng cấp ${lv - 1} để mở`)
    await expect(tile.locator('.tile-lock')).toBeVisible()
  }
  // Bấm vào ô khoá không đổi lựa chọn
  await tiles.nth(4).click({ force: true })
  await expect(page.locator('.level-desc-box')).toContainText('Cấp 1')
  // Chế độ hai người luôn mở
  await page.getByRole('radio', { name: 'Hai người chơi' }).click()
  await expect(page.locator('.level-desc-box.pvp')).toBeVisible()
  for (let i = 0; i < 5; i++) await expect(tiles.nth(i)).toBeDisabled()

  console.log(`[${testInfo.project.name}] cấp bị khoá: 2–5 · lỗi console: ${errors.length ? errors.join(' | ') : 'không có'}`)
  expect(errors).toEqual([])
})
