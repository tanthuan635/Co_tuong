// Khung "Nước đi" không làm dài trang (cuộn bên trong) và nút "Đi lại".
import { expect, test, type Page } from '@playwright/test'
import { START_FEN, moveToUci } from '../src/core/fen'
import { createGame, currentPosition, gameResult, playMove, repetitionCount } from '../src/core/game'
import { legalMoves } from '../src/core/rules'

const GAME_KEY = 'co-tuong:game:v1'
const SETTINGS_KEY = 'co-tuong:settings:v1'

/** Ván hợp lệ dài `plies` nửa nước: chọn ngẫu nhiên (có seed) nước không ăn quân, không lặp thế, ván chưa kết thúc. */
function longGame(plies: number, seed = 7): string[] {
  let s = seed
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
  let game = createGame()
  while (game.moves.length < plies) {
    const pos = currentPosition(game)
    const quiet = legalMoves(pos).filter((m) => !pos.board[m.to.row]![m.to.col])
    let next = null
    for (let tries = 0; tries < 50 && !next; tries++) {
      const g = playMove(game, quiet[Math.floor(rnd() * quiet.length)]!)
      if (gameResult(g).status === 'ongoing' && repetitionCount(g) < 2) next = g
    }
    if (!next) throw new Error('không tạo được ván dài')
    game = next
  }
  return game.moves.map(moveToUci)
}

/**
 * Vị trí từng quân + chữ trên quân. computed = vị trí đang vẽ thật (đang trượt thì là vị trí giữa chừng),
 * dùng để kiểm tra quân hiện ngay không trượt; target = vị trí đích trong style.
 */
async function boardSnapshot(page: Page, mode: 'computed' | 'target' = 'computed'): Promise<string[]> {
  return page.locator('.piece-g').evaluateAll(
    (gs, m) =>
      gs.map((g) => `${g.textContent!.trim()}@${m === 'computed' ? getComputedStyle(g).transform : (g as HTMLElement).style.transform}`).sort(),
    mode,
  )
}
async function plies(page: Page): Promise<number> {
  return page.locator('.move-list td').evaluateAll((tds) => tds.filter((td) => td.textContent!.trim() !== '').length)
}
async function playMove2(page: Page, from: [number, number], to: [number, number]) {
  await page.locator(`[data-square="${from[0]},${from[1]}"]`).click()
  await page.locator(`[data-square="${to[0]},${to[1]}"]`).click()
}

test.describe('khung Nước đi không làm dài trang', () => {
  test.beforeEach(async ({ page }) => {
    const moves = longGame(80)
    await page.addInitScript(
      ([gk, sk, mv, fen]) => {
        localStorage.setItem(sk, JSON.stringify({ opponent: 0, playerColor: 'red', colorChoice: 'red' }))
        localStorage.setItem(gk, JSON.stringify({ opponent: 0, playerColor: 'red', startFen: fen, moves: mv }))
      },
      [GAME_KEY, SETTINGS_KEY, moves, START_FEN] as const,
    )
  })

  for (const [w, h] of [
    [1280, 720],
    [1024, 768],
  ] as const) {
    test(`${w}×${h}: 80 nửa nước, trang vừa màn hình, danh sách tự cuộn tới nước mới nhất`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h })
      await page.goto('/')
      await page.locator('.continue').click()
      await expect(page.locator('.board')).toBeVisible()
      await expect.poll(() => plies(page)).toBe(80)
      const m = await page.evaluate(() => {
        const sc = document.querySelector('.move-list .scroller') as HTMLElement
        return {
          doc: document.documentElement.scrollHeight,
          inner: innerHeight,
          scH: sc.scrollHeight,
          scC: sc.clientHeight,
        }
      })
      expect(m.doc).toBeLessThanOrEqual(m.inner)
      expect(m.scH).toBeGreaterThan(m.scC)
      // Đi thêm một nước: danh sách cuộn xuống cuối
      await page.locator('.move-list .scroller').evaluate((el) => (el.scrollTop = 0))
      // Đi một nước bất kỳ hợp lệ (bấm quân rồi bấm chấm đi được đầu tiên)
      const moved = await tryAnyMove(page)
      expect(moved).toBe(true)
      await expect
        .poll(() =>
          page.locator('.move-list .scroller').evaluate((el) => Math.abs(el.scrollHeight - el.clientHeight - el.scrollTop) < 4),
        )
        .toBe(true)
      expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true)
    })
  }

  test('375 px: trang không dài ra theo số nước', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/')
    await page.locator('.continue').click()
    await expect(page.locator('.board')).toBeVisible()
    await expect.poll(() => plies(page)).toBe(80)
    const doc = await page.evaluate(() => document.documentElement.scrollHeight)
    expect(doc).toBeLessThanOrEqual(812 + 40)
  })
})

/** Bấm lần lượt từng quân của bên đang đi cho tới khi có chấm đi được, rồi đi nước đó. */
async function tryAnyMove(page: Page): Promise<boolean> {
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      await page.locator(`[data-square="${r},${c}"]`).click()
      const dot = page.locator('.target-dot').first()
      if (await dot.count()) {
        const box = await dot.boundingBox()
        if (box) {
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
          return true
        }
      }
    }
  }
  return false
}

test.describe('nút Đi lại', () => {
  test('đánh với máy (cầm Đỏ): đi 1 nước, máy trả lời, Đi lại về đúng thế ban đầu, quân hiện ngay', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: /Chơi ngay/i }).click()
    await expect(page.locator('.board')).toBeVisible()
    const undoBtn = page.locator('.undo-btn:visible')
    await expect(undoBtn).toBeDisabled()
    const start = await boardSnapshot(page)

    await playMove2(page, [7, 7], [7, 4])
    await expect.poll(() => plies(page), { timeout: 15_000 }).toBe(2)
    await expect(undoBtn).toBeEnabled()
    await undoBtn.click()
    // Ngay sau khi bấm (không chờ hiệu ứng): quân đã ở vị trí cũ, không trượt
    expect(await boardSnapshot(page)).toEqual(start)
    expect(await plies(page)).toBe(0)
    await expect(undoBtn).toBeDisabled()
    await expect(page.locator('.last-to')).toHaveCount(0)
  })

  test('hai người chơi: đi 2 nước, Đi lại lùi 1 nửa nước về đúng thế trước', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('radio', { name: 'Hai người chơi' }).click()
    await page.getByRole('button', { name: /Chơi ngay/i }).click()
    await expect(page.locator('.board')).toBeVisible()
    await playMove2(page, [7, 7], [7, 4])
    await expect.poll(() => plies(page)).toBe(1)
    const afterFirst = await boardSnapshot(page, 'target')
    await playMove2(page, [0, 7], [2, 6])
    await expect.poll(() => plies(page)).toBe(2)
    await page.locator('.undo-btn:visible').click()
    expect(await boardSnapshot(page, 'target')).toEqual(afterFirst)
    expect(await plies(page)).toBe(1)
    // Tới lượt Đen lại: đi lại được nước khác
    await playMove2(page, [0, 1], [2, 2])
    await expect.poll(() => plies(page)).toBe(2)
  })

  test('cầm Đen, máy mới đi nước đầu: nút Đi lại bị khoá', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('radio', { name: /^Đen/ }).click()
    await page.getByRole('button', { name: /Chơi ngay/i }).click()
    await expect.poll(() => plies(page), { timeout: 15_000 }).toBe(1)
    await expect(page.locator('.undo-btn:visible')).toBeDisabled()
  })
})

test('ván đã kết thúc vẫn đi lại được: hộp thông báo đóng, ván tiếp tục', async ({ page }) => {
  // Đỏ chiếu bí Đen ở nước cuối (cùng chuỗi với src/progress.test.ts); chơi hai người, lưu sẵn tới trước nước cuối
  const RED_MATES = ['b1c3','a10a9','b3b10','a9h9','h3h9','b8b1','a1b1','h8b8','b1b8','i10i8','b8i8','g10e8','i8e8','f10e9','h9i9','h10f9','e8e9','e10f10','i1i3','f9h10','i3f3','h10f9','f3f9']
  await page.addInitScript(
    ([gk, sk, mv, fen]) => {
      localStorage.setItem(sk, JSON.stringify({ opponent: 0, playerColor: 'red', colorChoice: 'red' }))
      localStorage.setItem(gk, JSON.stringify({ opponent: 0, playerColor: 'red', startFen: fen, moves: mv }))
    },
    [GAME_KEY, SETTINGS_KEY, RED_MATES.slice(0, -1), START_FEN] as const,
  )
  await page.goto('/')
  await page.locator('.continue').click()
  await expect.poll(() => plies(page)).toBe(22)
  // Nước cuối f3f9: cột f = 5, hàng 3 -> row 7, hàng 9 -> row 1
  await playMove2(page, [7, 5], [1, 5])
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Đỏ thắng!')
  await dialog.getByRole('button', { name: /Đi lại/ }).click()
  await expect(dialog).toBeHidden()
  expect(await plies(page)).toBe(22)
  // Ván tiếp tục: Đỏ đi lại được nước khác
  await expect(page.locator('.undo-btn:visible')).toBeEnabled()
  await playMove2(page, [7, 5], [1, 5])
  await expect(dialog).toContainText('Đỏ thắng!')
})
