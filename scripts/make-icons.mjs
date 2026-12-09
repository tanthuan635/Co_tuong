// Xuất icon PNG cho PWA từ 2 file SVG trong public/icons/ (dùng Playwright có sẵn, không cần thêm package).
// Chạy lại khi sửa SVG:  node scripts/make-icons.mjs
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { webkit } from 'playwright'

const dir = new URL('../public/icons/', import.meta.url)
const svg = (name) => readFileSync(new URL(name, dir), 'utf8')
const jobs = [
  { src: 'icon.svg', out: 'icon-192.png', size: 192, transparent: true },
  { src: 'icon.svg', out: 'icon-512.png', size: 512, transparent: true },
  { src: 'icon-maskable.svg', out: 'icon-maskable-512.png', size: 512, transparent: false },
  // iOS tự bo góc và không hỗ trợ nền trong suốt: dùng bản tràn viền
  { src: 'icon-maskable.svg', out: 'apple-touch-icon.png', size: 180, transparent: false },
  { src: 'icon.svg', out: 'favicon-32.png', size: 32, transparent: true },
]

const browser = await webkit.launch()
for (const j of jobs) {
  const page = await browser.newPage({ viewport: { width: j.size, height: j.size } })
  await page.setContent(
    `<html><body style="margin:0;background:transparent">` +
      svg(j.src).replace('<svg ', `<svg width="${j.size}" height="${j.size}" `) +
      `</body></html>`,
  )
  await page.screenshot({ path: fileURLToPath(new URL(j.out, dir)), omitBackground: j.transparent })
  await page.close()
  console.log('icons/' + j.out)
}
await browser.close()
