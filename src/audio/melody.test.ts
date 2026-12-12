import { describe, expect, it } from 'vitest'
import { DEGREES, NOTE_NAMES, SCALE_FREQS, STABLE_DEGREES, generateMelody, mulberry32, type MelodyEvent } from './melody'

const notes = (evs: MelodyEvent[]) => evs.filter((e): e is Extract<MelodyEvent, { kind: 'note' }> => e.kind === 'note')
/** Tách thành các câu (các nốt giữa hai quãng nghỉ). */
function phrases(evs: MelodyEvent[]) {
  const out: Extract<MelodyEvent, { kind: 'note' }>[][] = [[]]
  for (const e of evs) {
    if (e.kind === 'rest') out.push([])
    else out[out.length - 1]!.push(e)
  }
  return out.filter((p) => p.length)
}
const SEEDS = Array.from({ length: 200 }, (_, i) => i * 7919 + 1)

describe('Thang ngũ cung', () => {
  it('10 bậc C D E G A trong 2 quãng tám, tần số đúng tỉ lệ quãng tám', () => {
    expect(NOTE_NAMES.map((n) => n[0]).join('')).toBe('CDEGACDEGA')
    expect(SCALE_FREQS).toHaveLength(10)
    for (let i = 0; i < 5; i++) expect(SCALE_FREQS[i + 5]! / SCALE_FREQS[i]!).toBeCloseTo(2, 2)
  })
})

describe('Sinh giai điệu', () => {
  it('chỉ dùng nốt ngũ cung trong khoảng 2 quãng tám (cả nốt luyến)', () => {
    for (const seed of SEEDS) {
      for (const n of notes(generateMelody(seed, 12))) {
        expect(Number.isInteger(n.degree)).toBe(true)
        expect(n.degree).toBeGreaterThanOrEqual(0)
        expect(n.degree).toBeLessThan(DEGREES)
        if (n.glideTo !== undefined) {
          expect(n.glideTo).toBeGreaterThanOrEqual(0)
          expect(n.glideTo).toBeLessThan(DEGREES)
          expect(Math.abs(n.glideTo - n.degree)).toBe(1)
        }
      }
    }
  })
  it('không lặp một nốt quá 3 lần liền (kể cả qua quãng nghỉ)', () => {
    for (const seed of SEEDS) {
      let prev = -1
      let run = 0
      for (const n of notes(generateMelody(seed, 20, { stepChance: 0.2, skipChance: 0.1, leapChance: 0 }))) {
        run = n.degree === prev ? run + 1 : 1
        prev = n.degree
        expect(run, `seed ${seed}`).toBeLessThanOrEqual(3)
      }
    }
  })
  it('mỗi câu 4–8 nốt, sau mỗi câu là quãng nghỉ 2–4 phách', () => {
    for (const seed of SEEDS) {
      const evs = generateMelody(seed, 10)
      const ps = phrases(evs)
      expect(ps).toHaveLength(10)
      for (const p of ps) {
        expect(p.length).toBeGreaterThanOrEqual(4)
        expect(p.length).toBeLessThanOrEqual(8)
      }
      const rests = evs.filter((e) => e.kind === 'rest')
      expect(rests).toHaveLength(10)
      for (const r of rests) {
        expect(r.beats).toBeGreaterThanOrEqual(2)
        expect(r.beats).toBeLessThanOrEqual(4)
      }
      expect(evs[evs.length - 1]!.kind).toBe('rest')
    }
  })
  it('nốt cuối câu là C hoặc G và ngân dài', () => {
    for (const seed of SEEDS) {
      for (const p of phrases(generateMelody(seed, 10))) {
        const last = p[p.length - 1]!
        expect(STABLE_DEGREES as readonly number[]).toContain(last.degree)
        expect(last.beats).toBeGreaterThanOrEqual(2)
        expect(last.glideTo).toBeUndefined()
      }
    }
  })
  it('chủ yếu đi bậc liền kề, ít khi nhảy quãng', () => {
    let steps = 0
    let leaps = 0
    let total = 0
    for (const seed of SEEDS) {
      const ns = notes(generateMelody(seed, 10))
      for (let i = 1; i < ns.length; i++) {
        const d = Math.abs(ns[i]!.degree - ns[i - 1]!.degree)
        if (d === 1) steps++
        if (d >= 3) leaps++
        total++
      }
    }
    expect(steps / total).toBeGreaterThan(0.45)
    expect(leaps / total).toBeLessThan(0.25)
  })
  it('có nốt luyến nhưng không nhiều', () => {
    const ns = SEEDS.flatMap((s) => notes(generateMelody(s, 10)))
    const glides = ns.filter((n) => n.glideTo !== undefined).length / ns.length
    expect(glides).toBeGreaterThan(0.02)
    expect(glides).toBeLessThan(0.25)
  })
  it('cùng seed cho cùng giai điệu, seed khác cho giai điệu khác', () => {
    expect(generateMelody(42, 8)).toEqual(generateMelody(42, 8))
    expect(generateMelody(42, 8)).not.toEqual(generateMelody(43, 8))
  })
  it('mulberry32 cho số trong [0, 1) và tái lập được', () => {
    const a = mulberry32(7)
    const b = mulberry32(7)
    for (let i = 0; i < 1000; i++) {
      const x = a()
      expect(x).toBe(b())
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(1)
    }
  })
})
