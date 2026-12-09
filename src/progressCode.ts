// Mã tiến độ để chuyển sang máy khác (không cần backend), dạng "CT-XXXX-XXXX".
//
// Bảng chữ: 2–9 và A–Z, bỏ các ký tự dễ nhầm 0/O, 1/I/L => 31 ký hiệu (31 là số nguyên tố).
// 8 ký tự sau "CT":
//   [0]     phiên bản định dạng (hiện là 1)
//   [1..5]  dữ liệu: số P (cấp đã mở, đối thủ đang chọn, màu quân: Đỏ/Đen/Ngẫu nhiên) được xáo bằng phép nhân khả nghịch
//           modulo 31^5 để mã trông khác nhau; giải mã ra P ngoài khoảng hợp lệ thì coi là mã hỏng
//   [6..7]  2 ký tự kiểm tra: tổng có trọng số modulo 31. Vì 31 nguyên tố và trọng số khác 0,
//           gõ sai bất kỳ 1 ký tự nào (hoặc đảo 2 ký tự liền nhau khác nhau) đều bị phát hiện.
// Mục đích là phát hiện gõ nhầm, không phải chống gian lận.

import { clampLevel, MAX_LEVEL, MIN_LEVEL } from './progress'
import type { ColorChoice } from './core/types'

export const CODE_VERSION = 1
export const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
const BASE = ALPHABET.length // 31
const DATA_LEN = 5
const SPACE = BASE ** DATA_LEN // 31^5 = 28 629 151
const SCRAMBLE_MUL = 1234567
const SCRAMBLE_ADD = 9876543
const OPPONENTS = MAX_LEVEL + 1 // 0 = hai người, 1..5 = cấp máy
const COLORS: ColorChoice[] = ['red', 'black', 'random']
const PAYLOADS = MAX_LEVEL * OPPONENTS * COLORS.length // 90

export interface ProgressData {
  /** Cấp cao nhất đã mở khoá (1..5). */
  maxUnlocked: number
  /** Đối thủ đang chọn: 0 = hai người, 1..5 = cấp của máy. */
  opponent: number
  /** Màu chọn ở sảnh, kể cả "ngẫu nhiên" (bốc thăm khi vào ván). */
  playerColor: ColorChoice
}

export type DecodeResult = { ok: true; data: ProgressData } | { ok: false; error: string }

// ---- Số học modulo ----

/** Nghịch đảo của a modulo m (Euclid mở rộng); a và m phải nguyên tố cùng nhau. */
function modInverse(a: number, m: number): number {
  let [r0, r1] = [a % m, m]
  let [s0, s1] = [1, 0]
  while (r1 !== 0) {
    const q = Math.floor(r0 / r1)
    ;[r0, r1] = [r1, r0 - q * r1]
    ;[s0, s1] = [s1, s0 - q * s1]
  }
  if (r0 !== 1) throw new Error('SCRAMBLE_MUL phải nguyên tố cùng nhau với 31^5')
  return ((s0 % m) + m) % m
}
const SCRAMBLE_INV = modInverse(SCRAMBLE_MUL, SPACE)
/** (a * b) mod m mà không tràn số: a, b < 31^5 nên tích < 2^53. */
const mulMod = (a: number, b: number, m: number) => (a * b) % m

/** 2 ký tự kiểm tra cho 6 giá trị đầu (phiên bản + dữ liệu). */
function checksum(values: number[]): [number, number] {
  let k1 = 0
  let k2 = 0
  values.forEach((v, i) => {
    k1 += (i + 1) * v
    k2 += (2 * i + 5) * v
  })
  return [k1 % BASE, k2 % BASE]
}

// ---- Mã hoá ----

function toPayload(d: ProgressData): number {
  const max = Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, Math.round(d.maxUnlocked)))
  const opponent = clampLevel(Math.round(d.opponent), max)
  const color = Math.max(0, COLORS.indexOf(d.playerColor))
  return ((max - 1) * OPPONENTS + opponent) * COLORS.length + color
}

function fromPayload(p: number): ProgressData {
  const color = p % COLORS.length
  const rest = Math.floor(p / COLORS.length)
  return { maxUnlocked: Math.floor(rest / OPPONENTS) + 1, opponent: rest % OPPONENTS, playerColor: COLORS[color]! }
}

/** Tạo mã "CT-XXXX-XXXX". Giá trị lạ được kẹp về khoảng hợp lệ (đối thủ không vượt quá cấp đã mở). */
export function encodeProgress(d: ProgressData): string {
  const scrambled = (mulMod(toPayload(d), SCRAMBLE_MUL, SPACE) + SCRAMBLE_ADD) % SPACE
  const data: number[] = []
  let n = scrambled
  for (let i = 0; i < DATA_LEN; i++) {
    data.unshift(n % BASE)
    n = Math.floor(n / BASE)
  }
  const values = [CODE_VERSION, ...data]
  const chars = [...values, ...checksum(values)].map((v) => ALPHABET[v]!).join('')
  return `CT-${chars.slice(0, 4)}-${chars.slice(4)}`
}

// ---- Giải mã ----

/** Viết hoa, bỏ khoảng trắng và dấu gạch (kể cả gạch dài do bàn phím điện thoại tự đổi). */
export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[\s\-‐-―_.]/g, '')
}

export function decodeProgress(input: string): DecodeResult {
  const fail = (error: string): DecodeResult => ({ ok: false, error })
  // Đếm theo ký tự thật (code point) để emoji hay ký tự lạ không làm lệch độ dài
  let chars = [...normalizeCode(typeof input === 'string' ? input : '')]
  if (!chars.length) return fail('Bạn chưa nhập mã.')
  if (chars.length === 10 && chars[0] === 'C' && chars[1] === 'T') chars = chars.slice(2)
  if (chars.length !== 8) return fail('Mã phải có dạng CT-XXXX-XXXX (8 ký tự sau chữ CT).')

  const bad = [...new Set(chars.filter((ch) => !ALPHABET.includes(ch)))]
  if (bad.length) {
    return fail(
      `Mã có ký tự không dùng: ${bad.map((c) => `"${c}"`).join(', ')}. Mã không bao giờ có chữ O, I, L và số 0, 1.`,
    )
  }

  const values = chars.map((ch) => ALPHABET.indexOf(ch))
  const [k1, k2] = checksum(values.slice(0, 6))
  if (values[6] !== k1 || values[7] !== k2) return fail('Mã bị sai, có thể gõ nhầm một ký tự. Kiểm tra lại nhé.')

  const version = values[0]!
  if (version > CODE_VERSION) return fail('Mã này được tạo bởi phiên bản Cờ Tướng mới hơn, bản này chưa đọc được.')
  if (version !== CODE_VERSION) return fail('Mã không hợp lệ (phiên bản mã không được hỗ trợ).')

  const scrambled = values.slice(1, 6).reduce((n, v) => n * BASE + v, 0)
  const payload = mulMod((scrambled - SCRAMBLE_ADD + SPACE) % SPACE, SCRAMBLE_INV, SPACE)
  if (payload >= PAYLOADS) return fail('Mã không hợp lệ.')
  const data = fromPayload(payload)
  // Mã do bản này tạo luôn có đối thủ <= cấp đã mở
  if (data.opponent > data.maxUnlocked) return fail('Mã không hợp lệ.')
  return { ok: true, data }
}

// ---- Quy tắc nhập ----

export type ImportPlan =
  | { kind: 'upgrade'; codeLevel: number; currentLevel: number }
  | { kind: 'lower' | 'same'; codeLevel: number; currentLevel: number; question: string }

/** Cấp trong mã cao hơn hiện tại thì áp dụng ngay; thấp hơn hoặc bằng thì phải hỏi (mặc định là không). */
export function planImport(currentMax: number, data: ProgressData): ImportPlan {
  const codeLevel = data.maxUnlocked
  const currentLevel = currentMax
  if (codeLevel > currentMax) return { kind: 'upgrade', codeLevel, currentLevel }
  if (codeLevel < currentMax) {
    return {
      kind: 'lower',
      codeLevel,
      currentLevel,
      question: `Mã này chỉ tới cấp ${codeLevel}, thấp hơn tiến độ hiện tại (cấp ${currentMax}). Vẫn dùng?`,
    }
  }
  return {
    kind: 'same',
    codeLevel,
    currentLevel,
    question: `Mã này tới cấp ${codeLevel}, bằng tiến độ hiện tại. Vẫn dùng (chỉ đổi cài đặt cấp đang chọn và màu quân)?`,
  }
}

/** Trạng thái sau khi nhập: tiến độ lấy theo mã, cấp đang chọn không vượt quá cấp đã mở. */
export function applyImport(data: ProgressData): ProgressData {
  const maxUnlocked = Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, data.maxUnlocked))
  return { maxUnlocked, opponent: clampLevel(data.opponent, maxUnlocked), playerColor: data.playerColor }
}

/** Lời báo sau khi nhập xong. */
export function importedMessage(plan: ImportPlan): string {
  if (plan.kind === 'upgrade') return `Đã mở khoá tới cấp ${plan.codeLevel}.`
  if (plan.kind === 'lower') return `Đã dùng mã: tiến độ bây giờ là cấp ${plan.codeLevel}.`
  return 'Đã dùng mã: cập nhật cài đặt.'
}
