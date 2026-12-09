import { describe, expect, it } from 'vitest'
import type { ColorChoice } from './core/types'
import {
  ALPHABET,
  applyImport,
  decodeProgress,
  encodeProgress,
  importedMessage,
  normalizeCode,
  planImport,
  type ProgressData,
} from './progressCode'

const COLORS: ColorChoice[] = ['red', 'black', 'random']

/** Mọi tổ hợp hợp lệ: cấp đã mở 1–5, đối thủ 0..cấp đã mở, 3 lựa chọn màu (Đỏ, Đen, Ngẫu nhiên). */
function allValid(): ProgressData[] {
  const out: ProgressData[] = []
  for (let max = 1; max <= 5; max++)
    for (let opponent = 0; opponent <= max; opponent++)
      for (const playerColor of COLORS) out.push({ maxUnlocked: max, opponent, playerColor })
  return out
}

/** Bỏ "CT" và dấu gạch, còn 8 ký tự. */
const body = (code: string) => code.slice(3).replace('-', '')
const withBody = (b: string) => `CT-${b.slice(0, 4)}-${b.slice(4)}`

describe('Định dạng mã', () => {
  it('bảng chữ có 31 ký tự, không có ký tự dễ nhầm', () => {
    expect(ALPHABET).toHaveLength(31)
    for (const ch of '01OIL') expect(ALPHABET).not.toContain(ch)
    expect(new Set(ALPHABET).size).toBe(31)
  })
  it('dạng CT-XXXX-XXXX, chỉ dùng ký tự trong bảng chữ', () => {
    for (const d of allValid()) {
      const code = encodeProgress(d)
      expect(code).toMatch(/^CT-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/)
    }
  })
  it('mỗi tổ hợp cho một mã khác nhau', () => {
    const codes = allValid().map(encodeProgress)
    expect(new Set(codes).size).toBe(codes.length)
  })
})

describe('Xuất rồi nhập lại', () => {
  it('đủ 60 tổ hợp: (2+3+4+5+6 lựa chọn đối thủ) × 3 màu', () => {
    expect(allValid()).toHaveLength(60)
    expect(allValid().filter((d) => d.playerColor === 'random')).toHaveLength(20)
  })
  it('ra đúng dữ liệu với mọi cấp 1–5 và mọi cài đặt', () => {
    for (const d of allValid()) {
      const r = decodeProgress(encodeProgress(d))
      expect(r).toEqual({ ok: true, data: d })
    }
  })
  it('đối thủ vượt cấp đã mở thì kẹp lại khi xuất', () => {
    const r = decodeProgress(encodeProgress({ maxUnlocked: 2, opponent: 5, playerColor: 'black' }))
    expect(r).toEqual({ ok: true, data: { maxUnlocked: 2, opponent: 2, playerColor: 'black' } })
  })
  it('màu "ngẫu nhiên" giữ nguyên, không bị đổi thành Đỏ/Đen', () => {
    for (let max = 1; max <= 5; max++) {
      const r = decodeProgress(encodeProgress({ maxUnlocked: max, opponent: max, playerColor: 'random' }))
      expect(r.ok && r.data.playerColor).toBe('random')
    }
  })
  it('chế độ hai người (đối thủ 0) giữ nguyên', () => {
    const r = decodeProgress(encodeProgress({ maxUnlocked: 1, opponent: 0, playerColor: 'red' }))
    expect(r.ok && r.data.opponent).toBe(0)
  })
})

describe('Nhập: không phân biệt hoa thường, bỏ khoảng trắng và dấu gạch', () => {
  const d: ProgressData = { maxUnlocked: 4, opponent: 3, playerColor: 'black' }
  const code = encodeProgress(d)
  it.each([
    ['chữ thường', code.toLowerCase()],
    ['không có dấu gạch', code.replace(/-/g, '')],
    ['có khoảng trắng', `  ${code.split('').join(' ')}  `],
    ['không có chữ CT', body(code)],
    ['gạch dài do điện thoại tự đổi', code.replace(/-/g, '–')],
    ['xuống dòng', code.replace('-', '\n')],
  ])('%s', (_, input) => {
    expect(decodeProgress(input)).toEqual({ ok: true, data: d })
  })
  it('normalizeCode', () => {
    expect(normalizeCode(' ct-ab cd-ef gh ')).toBe('CTABCDEFGH')
  })
})

describe('Phát hiện gõ sai', () => {
  it('sai bất kỳ 1 ký tự nào (mọi vị trí, mọi ký tự thay thế, mọi mã hợp lệ) đều bị phát hiện', () => {
    let checked = 0
    for (const d of allValid()) {
      const b = body(encodeProgress(d))
      for (let pos = 0; pos < 8; pos++) {
        for (const ch of ALPHABET) {
          if (ch === b[pos]) continue
          const typo = b.slice(0, pos) + ch + b.slice(pos + 1)
          const r = decodeProgress(withBody(typo))
          expect(r.ok, `${b} -> ${typo}`).toBe(false)
          checked++
        }
      }
    }
    expect(checked).toBe(allValid().length * 8 * 30)
  })
  it('đảo 2 ký tự liền nhau (khác nhau) bị phát hiện', () => {
    for (const d of allValid()) {
      const b = body(encodeProgress(d))
      for (let pos = 0; pos < 7; pos++) {
        if (b[pos] === b[pos + 1]) continue
        const swapped = b.slice(0, pos) + b[pos + 1] + b[pos] + b.slice(pos + 2)
        expect(decodeProgress(withBody(swapped)).ok, `${b} -> ${swapped}`).toBe(false)
      }
    }
  })
  it('báo lỗi gõ nhầm bằng tiếng Việt', () => {
    const b = body(encodeProgress({ maxUnlocked: 3, opponent: 1, playerColor: 'red' }))
    const typo = (b[2] === 'A' ? 'B' : 'A') // đổi ký tự thứ 3
    const r = decodeProgress(withBody(b.slice(0, 2) + typo + b.slice(3)))
    expect(r).toEqual({ ok: false, error: 'Mã bị sai, có thể gõ nhầm một ký tự. Kiểm tra lại nhé.' })
  })
})

describe('Mã rác, rỗng, phiên bản lạ: báo lỗi, không crash', () => {
  it.each([
    ['chuỗi rỗng', '', 'Bạn chưa nhập mã.'],
    ['chỉ khoảng trắng và gạch', '  - -  ', 'Bạn chưa nhập mã.'],
    ['quá ngắn', 'CT-ABCD', 'Mã phải có dạng CT-XXXX-XXXX (8 ký tự sau chữ CT).'],
    ['quá dài', 'CT-ABCD-EFGH-JK', 'Mã phải có dạng CT-XXXX-XXXX (8 ký tự sau chữ CT).'],
    ['tiền tố khác', 'XY-ABCD-EFGH', 'Mã phải có dạng CT-XXXX-XXXX (8 ký tự sau chữ CT).'],
  ])('%s', (_, input, error) => {
    expect(decodeProgress(input)).toEqual({ ok: false, error })
  })
  it('ký tự dễ nhầm và ký tự lạ: chỉ rõ ký tự nào', () => {
    const r = decodeProgress('CT-O0I1-L2😀3')
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.error).toContain('"O"')
      expect(r.error).toContain('"0"')
      expect(r.error).toContain('chữ O, I, L và số 0, 1')
    }
  })
  it('chuỗi rác bất kỳ không làm crash', () => {
    const junk = ['null', 'undefined', '%%%%%%%%', 'CT-????-????', 'ct-' + 'z'.repeat(8), '😀'.repeat(8), 'CT-' + '\u0000'.repeat(8)]
    for (const s of junk) expect(() => decodeProgress(s)).not.toThrow()
    // không phải chuỗi (gọi sai từ JS) cũng không crash
    expect(decodeProgress(undefined as unknown as string)).toEqual({ ok: false, error: 'Bạn chưa nhập mã.' })
  })
  it('phiên bản mới hơn (checksum đúng) báo chưa hỗ trợ', () => {
    // Tạo mã "v2" hợp lệ về checksum bằng cách đổi ký tự phiên bản rồi tính lại 2 ký tự kiểm tra
    const b = body(encodeProgress({ maxUnlocked: 2, opponent: 1, playerColor: 'red' }))
    const values = [...b.slice(0, 6)].map((c) => ALPHABET.indexOf(c))
    values[0] = 2
    let k1 = 0
    let k2 = 0
    values.forEach((v, i) => {
      k1 += (i + 1) * v
      k2 += (2 * i + 5) * v
    })
    const v2 = values.map((v) => ALPHABET[v]).join('') + ALPHABET[k1 % 31] + ALPHABET[k2 % 31]
    expect(decodeProgress(withBody(v2))).toEqual({
      ok: false,
      error: 'Mã này được tạo bởi phiên bản Cờ Tướng mới hơn, bản này chưa đọc được.',
    })
  })
  it('checksum đúng nhưng dữ liệu ngoài khoảng hợp lệ: "Mã không hợp lệ"', () => {
    // Quét các mã v1 có checksum đúng; phần lớn giải ra số ngoài 60 tổ hợp => phải báo lỗi gọn
    let invalid = 0
    for (let n = 0; n < 2000; n++) {
      const values = [1, n % 31, Math.floor(n / 31) % 31, 7, 11, 13]
      let k1 = 0
      let k2 = 0
      values.forEach((v, i) => {
        k1 += (i + 1) * v
        k2 += (2 * i + 5) * v
      })
      const code = withBody(values.map((v) => ALPHABET[v]).join('') + ALPHABET[k1 % 31] + ALPHABET[k2 % 31])
      const r = decodeProgress(code)
      if (!r.ok) {
        expect(r.error).toBe('Mã không hợp lệ.')
        invalid++
      } else {
        expect(r.data.maxUnlocked).toBeGreaterThanOrEqual(1)
        expect(r.data.maxUnlocked).toBeLessThanOrEqual(5)
      }
    }
    expect(invalid).toBeGreaterThan(1900)
  })
})

describe('Quy tắc nhập', () => {
  it('cấp cao hơn: áp dụng luôn', () => {
    const plan = planImport(2, { maxUnlocked: 4, opponent: 4, playerColor: 'red' })
    expect(plan.kind).toBe('upgrade')
    expect(importedMessage(plan)).toBe('Đã mở khoá tới cấp 4.')
  })
  it('cấp thấp hơn: hỏi xác nhận với đúng câu hỏi', () => {
    const plan = planImport(5, { maxUnlocked: 2, opponent: 1, playerColor: 'red' })
    expect(plan).toMatchObject({
      kind: 'lower',
      question: 'Mã này chỉ tới cấp 2, thấp hơn tiến độ hiện tại (cấp 5). Vẫn dùng?',
    })
  })
  it('bằng cấp hiện tại: cũng hỏi', () => {
    const plan = planImport(3, { maxUnlocked: 3, opponent: 2, playerColor: 'black' })
    expect(plan.kind).toBe('same')
  })
  it('áp dụng: cấp đang chọn không vượt quá cấp đã mở; hai người giữ nguyên', () => {
    expect(applyImport({ maxUnlocked: 2, opponent: 5, playerColor: 'black' })).toEqual({
      maxUnlocked: 2,
      opponent: 2,
      playerColor: 'black',
    })
    expect(applyImport({ maxUnlocked: 3, opponent: 0, playerColor: 'red' }).opponent).toBe(0)
    expect(applyImport({ maxUnlocked: 4, opponent: 2, playerColor: 'random' }).playerColor).toBe('random')
  })
})
