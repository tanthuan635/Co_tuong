// Chuyển tiến độ bằng mã: xuất ở một "máy" (context), nhập ở máy mới có localStorage trống.
import { expect, test, type Browser, type Page } from '@playwright/test'

const PROGRESS_KEY = 'co-tuong:progress:v1'
const SETTINGS_KEY = 'co-tuong:settings:v1'

/** Mở một máy mới (context riêng, localStorage trống) với cùng cấu hình thiết bị của project. */
async function newMachine(
  browser: Browser,
  use: object,
  init?: { level: number; opponent: number; color: string; choice?: string },
) {
  const ctx = await browser.newContext(use)
  if (init) {
    await ctx.addInitScript(
      ([pk, sk, i]) => {
        localStorage.setItem(pk, JSON.stringify({ maxUnlockedLevel: i.level }))
        localStorage.setItem(sk, JSON.stringify({ opponent: i.opponent, playerColor: i.color, colorChoice: i.choice ?? i.color }))
      },
      [PROGRESS_KEY, SETTINGS_KEY, init] as const,
    )
  }
  const page = await ctx.newPage()
  await page.goto('/')
  return { ctx, page }
}

async function openTransfer(page: Page) {
  // Điện thoại: nút dưới "Chơi ngay"; desktop: nút ở góc thẻ luật. Chỉ một nút hiện.
  await page.locator('.transfer-inline:visible, .transfer-corner:visible').first().click()
  await expect(page.getByRole('dialog', { name: 'Chuyển tiến độ' })).toBeVisible()
}

async function importCode(page: Page, code: string) {
  await page.fill('#progress-code-input', code)
  await page.getByRole('button', { name: 'Nhập', exact: true }).click()
}

test('xuất mã ở máy cũ, nhập ở máy mới: mở đúng cấp và cài đặt', async ({ browser }, testInfo) => {
  const use = testInfo.project.use

  // Máy cũ: đã mở tới cấp 4, đang chọn cấp 3, cầm Đen
  const a = await newMachine(browser, use, { level: 4, opponent: 3, color: 'black' })
  await openTransfer(a.page)
  const code = (await a.page.locator('.code').textContent())!.trim()
  expect(code).toMatch(/^CT-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/)
  await a.ctx.close()

  // Máy mới: chưa có gì, chỉ cấp 1 mở
  const b = await newMachine(browser, use)
  expect(await b.page.evaluate((k) => localStorage.getItem(k), PROGRESS_KEY)).toBeNull()
  await openTransfer(b.page)

  // Gõ sai 1 ký tự: báo lỗi ngay dưới ô, không đổi tiến độ
  const typo = code.slice(0, 4) + (code[4] === 'A' ? 'B' : 'A') + code.slice(5)
  await importCode(b.page, typo)
  await expect(b.page.locator('#progress-code-msg')).toHaveText('Mã bị sai, có thể gõ nhầm một ký tự. Kiểm tra lại nhé.')
  await expect(b.page.locator('#progress-code-input')).toHaveAttribute('aria-invalid', 'true')

  // Gõ đúng nhưng chữ thường, có khoảng trắng: vẫn nhận
  await importCode(b.page, `  ${code.toLowerCase().replace(/-/g, ' ')} `)
  await expect(b.page.locator('#progress-code-msg')).toHaveText('Đã mở khoá tới cấp 4.')
  await b.page.getByRole('button', { name: 'Đóng' }).click()
  await expect(b.page.getByRole('dialog', { name: 'Chuyển tiến độ' })).toBeHidden()

  // Cấp 1–4 mở, cấp 5 khoá; cấp 3 đang chọn, cầm Đen
  const tiles = b.page.locator('.level-tiles .tile')
  for (let i = 0; i < 4; i++) await expect(tiles.nth(i)).toBeEnabled()
  await expect(tiles.nth(4)).toBeDisabled()
  await expect(tiles.nth(2)).toHaveAttribute('aria-checked', 'true')
  await expect(b.page.getByRole('radio', { name: /^Đen/ })).toHaveAttribute('aria-checked', 'true')
  expect(JSON.parse((await b.page.evaluate((k) => localStorage.getItem(k), PROGRESS_KEY))!)).toEqual({ maxUnlockedLevel: 4 })
  expect(JSON.parse((await b.page.evaluate((k) => localStorage.getItem(k), SETTINGS_KEY))!)).toEqual({
    opponent: 3,
    playerColor: 'black',
    colorChoice: 'black',
  })

  // Vẫn còn sau khi tải lại trang
  await b.page.reload()
  await expect(b.page.locator('.level-tiles .tile').nth(3)).toBeEnabled()
  console.log(`[${testInfo.project.name}] mã ${code}: máy mới mở tới cấp 4, cấp 3, cầm Đen`)
  await b.ctx.close()
})

test('mã có cấp thấp hơn: hỏi xác nhận, mặc định là không; màu Ngẫu nhiên đi theo mã', async ({ browser }, testInfo) => {
  const use = testInfo.project.use
  // Máy cũ chọn màu Ngẫu nhiên
  const a = await newMachine(browser, use, { level: 2, opponent: 2, color: 'red', choice: 'random' })
  await openTransfer(a.page)
  const code = (await a.page.locator('.code').textContent())!.trim()
  await expect(a.page.locator('.code-summary')).toContainText('màu ngẫu nhiên')
  await a.ctx.close()

  const b = await newMachine(browser, use, { level: 5, opponent: 5, color: 'red' })
  await openTransfer(b.page)
  await importCode(b.page, code)
  const confirm = b.page.getByRole('alertdialog')
  await expect(confirm).toContainText('Mã này chỉ tới cấp 2, thấp hơn tiến độ hiện tại (cấp 5). Vẫn dùng?')
  // Nút "Không" được chọn sẵn: Enter là không dùng
  await expect(confirm.getByRole('button', { name: 'Không' })).toBeFocused()
  await b.page.keyboard.press('Enter')
  await expect(confirm).toBeHidden()
  expect(await b.page.evaluate((k) => localStorage.getItem(k), PROGRESS_KEY)).toContain('"maxUnlockedLevel":5')

  // Chọn "Vẫn dùng" thì tiến độ về cấp 2, cấp đang chọn kẹp về 2
  await importCode(b.page, code)
  await confirm.getByRole('button', { name: 'Vẫn dùng' }).click()
  await expect(b.page.locator('#progress-code-msg')).toHaveText('Đã dùng mã: tiến độ bây giờ là cấp 2.')
  expect(JSON.parse((await b.page.evaluate((k) => localStorage.getItem(k), PROGRESS_KEY))!)).toEqual({ maxUnlockedLevel: 2 })
  const settings = JSON.parse((await b.page.evaluate((k) => localStorage.getItem(k), SETTINGS_KEY))!)
  expect(settings.opponent).toBe(2)
  expect(settings.colorChoice).toBe('random')
  await b.page.getByRole('button', { name: 'Đóng' }).click()
  await expect(b.page.getByRole('radio', { name: /^Ngẫu nhiên/ })).toHaveAttribute('aria-checked', 'true')
  await b.ctx.close()
})
