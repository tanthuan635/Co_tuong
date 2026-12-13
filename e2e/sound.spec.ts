// Âm thanh: phát đúng lúc (đi quân, ăn quân, máy đi), không phát khi vào lại ván, tắt được và nhớ cài đặt.
// Không nghe được trong test nên dùng nhật ký: app ghi tên tiếng vào window.__coTuongAudioLog nếu mảng này có.
import { expect, test, type Page } from '@playwright/test'

const AUDIO_KEY = 'co-tuong:audio:v1'

async function soundLog(page: Page): Promise<string[]> {
  return page.evaluate(() => ((window as unknown as { __coTuongAudioLog: string[] }).__coTuongAudioLog ?? []).filter((x) => x !== 'click'))
}
async function clearLog(page: Page) {
  await page.evaluate(() => {
    ;(window as unknown as { __coTuongAudioLog: string[] }).__coTuongAudioLog.length = 0
  })
}
async function playMove(page: Page, from: [number, number], to: [number, number]) {
  await page.locator(`[data-square="${from[0]},${from[1]}"]`).click()
  await page.locator(`[data-square="${to[0]},${to[1]}"]`).click()
}
/** Nút âm thanh đang hiện (màn rộng: chân trang; điện thoại: cạnh dòng "Nước thứ" / hàng nút ở sảnh). */
const soundBtn = (page: Page, label: RegExp) => page.locator('.sound:visible').getByRole('button', { name: label })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    ;(window as unknown as { __coTuongAudioLog: string[] }).__coTuongAudioLog = []
  })
})

test('đi quân, ăn quân, máy đi đều có tiếng; vào lại ván thì im', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  // Hai người: đi Pháo 2 tiến... ăn Mã (pháo nhảy qua pháo đen)
  await page.getByRole('radio', { name: 'Hai người chơi' }).click()
  await page.getByRole('button', { name: /Chơi ngay/i }).click()
  await expect(page.locator('.board')).toBeVisible()
  await clearLog(page)
  await playMove(page, [7, 1], [7, 4])
  await expect.poll(() => soundLog(page)).toEqual(['move'])
  await playMove(page, [0, 1], [2, 2])
  await playMove(page, [7, 7], [0, 7]) // pháo ăn mã
  await expect.poll(() => soundLog(page)).toEqual(['move', 'move', 'capture'])

  // Đi lại: quân về chỗ cũ ngay, không phát tiếng
  await clearLog(page)
  await page.locator('.undo-btn:visible').click()
  await page.waitForTimeout(600)
  expect(await soundLog(page)).toEqual([])

  // Về sảnh rồi "Tiếp tục": bàn cờ hiện lại nhưng không phát tiếng đi quân
  await page.locator('.back').click()
  await clearLog(page)
  await page.locator('.continue').click()
  await expect(page.locator('.board')).toBeVisible()
  await page.waitForTimeout(800)
  expect(await soundLog(page)).toEqual([])

  // Đánh với máy cấp 1: nước của mình và nước máy trả lời đều có tiếng
  await page.locator('.back').click()
  await page.getByRole('radio', { name: 'Chơi với máy' }).click()
  await page.getByRole('button', { name: /Chơi ngay/i }).click()
  const confirm = page.getByRole('alertdialog')
  if (await confirm.isVisible().catch(() => false)) await confirm.getByRole('button', { name: 'Ván mới' }).click()
  await expect(page.locator('.game-header')).toContainText('Cấp 1')
  await clearLog(page)
  await playMove(page, [7, 7], [7, 4])
  await expect.poll(() => (soundLog(page)).then((l) => l.length), { timeout: 15_000 }).toBeGreaterThanOrEqual(2)
  expect((await soundLog(page)).every((s) => s === 'move' || s === 'capture')).toBe(true)

  console.log(`[${testInfo.project.name}] tiếng: đi quân, ăn quân, máy trả lời; vào lại ván im lặng · lỗi: ${errors.length}`)
  expect(errors).toEqual([])
})

test('tắt hiệu ứng thì im, cài đặt được nhớ; bật nhạc nền không lỗi', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  // Mặc định: bật hiệu ứng, tắt nhạc
  await expect(soundBtn(page, /Hiệu ứng âm thanh/)).toHaveAttribute('aria-pressed', 'true')
  await expect(soundBtn(page, /Nhạc nền/)).toHaveAttribute('aria-pressed', 'false')

  await soundBtn(page, /Hiệu ứng âm thanh/).click()
  await soundBtn(page, /Nhạc nền/).click()
  expect(JSON.parse((await page.evaluate((k) => localStorage.getItem(k), AUDIO_KEY))!)).toMatchObject({ sfxOn: false, musicOn: true })

  await page.reload()
  await expect(soundBtn(page, /Hiệu ứng âm thanh/)).toHaveAttribute('aria-pressed', 'false')
  await expect(soundBtn(page, /Nhạc nền/)).toHaveAttribute('aria-pressed', 'true')

  // Hiệu ứng tắt: đi quân không phát tiếng
  await page.getByRole('radio', { name: 'Hai người chơi' }).click()
  await page.getByRole('button', { name: /Chơi ngay/i }).click()
  await clearLog(page)
  await playMove(page, [7, 1], [7, 4])
  await page.waitForTimeout(600)
  expect(await soundLog(page)).toEqual([])

  // Bảng âm lượng: chỉnh được, lưu lại
  await soundBtn(page, /^Âm lượng$/).click()
  await page.getByRole('slider', { name: 'Âm lượng nhạc nền' }).fill('0.2')
  expect(JSON.parse((await page.evaluate((k) => localStorage.getItem(k), AUDIO_KEY))!).musicVolume).toBeCloseTo(0.2)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(1500) // nhạc chạy một lúc
  expect(errors).toEqual([])
})
