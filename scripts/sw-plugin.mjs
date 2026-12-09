// Plugin Vite: sinh dist/sw.js từ scripts/sw-template.js sau khi build xong.
// Điền danh sách file cần precache (toàn bộ bản build, kể cả engine trong public/engine)
// và mã phiên bản = băm nội dung các file. File đổi thì sw.js đổi, trình duyệt thấy có bản mới.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'

/** Liệt kê mọi file trong thư mục (đường dẫn tương đối, dấu /). */
function listFiles(dir) {
  const out = []
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name)
      if (statSync(p).isDirectory()) walk(p)
      else out.push(relative(dir, p).split(sep).join('/'))
    }
  }
  walk(dir)
  return out.sort()
}

/** @returns {import('vite').Plugin} */
export function serviceWorker() {
  let outDir = 'dist'
  let root = process.cwd()
  return {
    name: 'co-tuong-service-worker',
    apply: 'build',
    configResolved(config) {
      root = config.root
      outDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const files = listFiles(outDir).filter((f) => f !== 'sw.js' && !f.endsWith('.map'))
      const template = readFileSync(resolve(root, 'scripts/sw-template.js'), 'utf8')
      // Phiên bản đổi khi bất kỳ file nào của bản build hoặc chính template service worker đổi
      const hash = createHash('sha256').update(template)
      for (const f of files) hash.update(f).update(readFileSync(join(outDir, f)))
      const version = hash.digest('hex').slice(0, 12)
      const urls = files.map((f) => (f === 'index.html' ? '/' : '/' + f))
      // Thay đúng 2 dòng khai báo (tên chỗ trống cũng xuất hiện trong comment của template)
      const VERSION_LINE = "const VERSION = '__VERSION__'"
      const PRECACHE_LINE = 'const PRECACHE = __PRECACHE__'
      if (!template.includes(VERSION_LINE) || !template.includes(PRECACHE_LINE)) {
        throw new Error('scripts/sw-template.js thiếu dòng khai báo VERSION/PRECACHE')
      }
      const sw = template
        .replace(VERSION_LINE, `const VERSION = ${JSON.stringify(version)}`)
        .replace(PRECACHE_LINE, `const PRECACHE = ${JSON.stringify(urls)}`)
      writeFileSync(join(outDir, 'sw.js'), sw)
      console.log(`sw.js: phiên bản ${version}, precache ${urls.length} file`)
    },
  }
}
