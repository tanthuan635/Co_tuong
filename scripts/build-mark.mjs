// Plugin Vite chỉ dùng cho test: nếu có biến môi trường CO_TUONG_BUILD_MARK thì gắn
// <meta name="co-tuong-build-mark" content="..."> vào index.html. Test cập nhật PWA dùng nó để build
// hai bản A, B thật sự khác nhau và nhận ra trang đang chạy bản nào. Build bình thường không đổi gì.
/** @returns {import('vite').Plugin} */
export function buildMark() {
  const mark = process.env.CO_TUONG_BUILD_MARK
  return {
    name: 'co-tuong-build-mark',
    apply: 'build',
    transformIndexHtml(html) {
      if (!mark) return html
      const safe = mark.replace(/[^\w.-]/g, '')
      return html.replace('</head>', `  <meta name="co-tuong-build-mark" content="${safe}" />\n  </head>`)
    },
  }
}
