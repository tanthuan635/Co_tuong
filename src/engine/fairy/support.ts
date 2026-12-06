// Kiểm tra trình duyệt có chạy được Fairy-Stockfish WASM không.
// Bản build dùng pthreads (cần SharedArrayBuffer => cross-origin isolation) và WASM SIMD.

export type FairySupport = { ok: true } | { ok: false; reason: string }

// Module WASM nhỏ nhất có dùng lệnh SIMD (theo wasm-feature-detect)
const SIMD_PROBE = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11,
])

export function hasWasmSimd(): boolean {
  try {
    return typeof WebAssembly === 'object' && WebAssembly.validate(SIMD_PROBE)
  } catch {
    return false
  }
}

export function checkFairySupport(): FairySupport {
  if (typeof WebAssembly !== 'object') {
    return { ok: false, reason: 'Trình duyệt không hỗ trợ WebAssembly.' }
  }
  if (!hasWasmSimd()) {
    return { ok: false, reason: 'Trình duyệt không hỗ trợ WebAssembly SIMD (cần Chrome 91+, Firefox 89+, Safari 16.4+).' }
  }
  if (typeof SharedArrayBuffer === 'undefined' || !globalThis.crossOriginIsolated) {
    return {
      ok: false,
      reason: 'Trang chưa bật cross-origin isolation (thiếu header COOP/COEP) nên không dùng được SharedArrayBuffer.',
    }
  }
  return { ok: true }
}

/** Số luồng cho engine: chừa 1 nhân cho giao diện, tối đa 4, ít nhất 1. */
export function engineThreads(hardwareConcurrency = globalThis.navigator?.hardwareConcurrency ?? 2): number {
  return Math.max(1, Math.min(hardwareConcurrency - 1, 4))
}
