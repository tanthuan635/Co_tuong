<script setup lang="ts">
// Sảnh game: màn hình đầu tiên khi mở web. Chọn chế độ, cấp độ, màu quân rồi vào ván.
import { computed, ref } from 'vue'
import type { Color } from '../core/types'
import { LEVELS } from '../engine/levels'

export type ColorChoice = Color | 'random'

const props = defineProps<{
  opponent: number
  playerColor: Color
  /** Mô tả ván đang chơi dở (nếu có) để hiện nút "Tiếp tục". */
  savedGame: { title: string; detail: string } | null
}>()
const emit = defineEmits<{ start: [opts: { opponent: number; color: ColorChoice }]; continue: [] }>()

const mode = ref<'ai' | 'pvp'>(props.opponent === 0 ? 'pvp' : 'ai')
const level = ref(props.opponent === 0 ? 1 : props.opponent)
const color = ref<ColorChoice>(props.playerColor)

const DESCRIPTIONS: Record<number, string> = {
  1: 'Mới tập chơi, hay đi hớ quân',
  2: 'Biết bắt quân, chưa nhìn xa',
  3: 'Tính trước vài nước',
  4: 'Nghĩ 2 giây mỗi nước',
  5: 'Fairy-Stockfish, rất mạnh',
}

const levels = computed(() => LEVELS.map((l) => ({ ...l, description: DESCRIPTIONS[l.level] ?? '' })))

const COLORS: { value: ColorChoice; label: string; hint: string }[] = [
  { value: 'red', label: 'Đỏ', hint: 'Đi trước' },
  { value: 'black', label: 'Đen', hint: 'Đi sau' },
  { value: 'random', label: 'Ngẫu nhiên', hint: 'Bốc thăm' },
]

function start() {
  emit('start', { opponent: mode.value === 'pvp' ? 0 : level.value, color: color.value })
}
</script>

<template>
  <section class="lobby" aria-labelledby="lobby-title">
    <header class="hero">
      <div class="hero-pieces" aria-hidden="true">
        <span class="hero-piece red">帥</span>
        <span class="vs">vs</span>
        <span class="hero-piece black">將</span>
      </div>
      <h1 id="lobby-title">Cờ Tướng</h1>
      <p class="tagline">Chơi cờ tướng với máy ngay trên trình duyệt</p>
    </header>

    <button v-if="savedGame" type="button" class="continue" @click="emit('continue')">
      <span class="continue-title">Tiếp tục ván đang chơi</span>
      <span class="continue-detail">{{ savedGame.title }} · {{ savedGame.detail }}</span>
    </button>

    <div class="card">
      <h2>Chế độ</h2>
      <div class="segmented" role="radiogroup" aria-label="Chế độ chơi">
        <button
          type="button"
          role="radio"
          :aria-checked="mode === 'ai'"
          :class="{ active: mode === 'ai' }"
          @click="mode = 'ai'"
        >
          Chơi với máy
        </button>
        <button
          type="button"
          role="radio"
          :aria-checked="mode === 'pvp'"
          :class="{ active: mode === 'pvp' }"
          @click="mode = 'pvp'"
        >
          Hai người chơi
        </button>
      </div>

      <template v-if="mode === 'ai'">
        <h2>Cấp độ</h2>
        <div class="levels" role="radiogroup" aria-label="Cấp độ">
          <button
            v-for="l in levels"
            :key="l.level"
            type="button"
            role="radio"
            class="level"
            :aria-checked="level === l.level"
            :class="{ active: level === l.level }"
            @click="level = l.level"
          >
            <span class="level-num">{{ l.level }}</span>
            <span class="level-text">
              <span class="level-name">{{ l.label }}</span>
              <span class="level-desc">{{ l.description }}</span>
            </span>
            <span class="level-stars" :aria-label="`Độ khó ${l.level}/5`">
              <i v-for="n in 5" :key="n" :class="{ on: n <= l.level }"></i>
            </span>
          </button>
        </div>
      </template>
      <p v-else class="pvp-note">Hai người chơi chung một máy, lần lượt đi quân. Bàn cờ quay theo màu bạn chọn.</p>

      <h2>{{ mode === 'ai' ? 'Bạn cầm quân' : 'Bên ngồi phía dưới' }}</h2>
      <div class="colors" role="radiogroup" aria-label="Màu quân">
        <button
          v-for="c in COLORS"
          :key="c.value"
          type="button"
          role="radio"
          class="color"
          :aria-checked="color === c.value"
          :class="[c.value, { active: color === c.value }]"
          @click="color = c.value"
        >
          <span class="swatch" aria-hidden="true"></span>
          <span class="color-label">{{ c.label }}</span>
          <span class="color-hint">{{ c.hint }}</span>
        </button>
      </div>

      <button type="button" class="start" @click="start">Vào ván</button>
    </div>

    <details class="rules">
      <summary>Luật cơ bản</summary>
      <ul>
        <li><b>Tướng</b> và <b>Sĩ</b> chỉ đi trong cung. Hai tướng không được đối mặt trên cùng cột mà không có quân chắn.</li>
        <li><b>Tượng</b> đi chéo 2 ô, không qua sông, bị cản nếu có quân ở giữa (mắt tượng).</li>
        <li><b>Mã</b> đi chữ L, bị cản chân nếu có quân sát bên theo hướng đi thẳng.</li>
        <li><b>Xe</b> đi thẳng bao xa cũng được. <b>Pháo</b> đi như xe, nhưng muốn ăn phải nhảy qua đúng 1 quân.</li>
        <li><b>Tốt</b> chỉ tiến; qua sông rồi được đi ngang.</li>
        <li>Chiếu bí hoặc làm đối phương hết nước đi là thắng. Chiếu mãi để lặp thế cờ thì bị xử thua.</li>
      </ul>
    </details>
  </section>
</template>

<style scoped>
.lobby {
  width: 100%;
  max-width: 560px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.hero {
  text-align: center;
  padding: 8px 0 0;
}
.hero-pieces {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 14px;
  margin-bottom: 6px;
}
.hero-piece {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 34px;
  font-weight: 700;
  background: radial-gradient(circle at 40% 35%, #fffaf0, #f6e7c6 70%, #e3cd9f);
  border: 2px solid #6b4a26;
  box-shadow:
    0 3px 6px rgba(58, 36, 16, 0.35),
    inset 0 0 0 5px #f6e7c6,
    inset 0 0 0 6.5px currentColor;
  font-family: 'KaiTi', 'STKaiti', 'Noto Serif SC', 'Songti SC', 'SimSun', serif;
}
.hero-piece.red {
  color: #b71c1c;
  transform: rotate(-8deg);
}
.hero-piece.black {
  color: #1a1a1a;
  transform: rotate(8deg);
}
.vs {
  font-size: 0.9rem;
  font-weight: 600;
  opacity: 0.6;
}
h1 {
  margin: 0;
  font-size: 2.2rem;
  letter-spacing: 0.02em;
}
.tagline {
  margin: 2px 0 0;
  opacity: 0.75;
}
.card {
  background: #fdf6e6;
  border: 1px solid #d9c29a;
  border-radius: 12px;
  padding: 14px 16px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
h2 {
  margin: 4px 0 0;
  font-size: 0.85rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  opacity: 0.7;
}
button {
  font: inherit;
  color: inherit;
  cursor: pointer;
}
.segmented {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 4px;
  background: #eedcb8;
  border-radius: 10px;
}
.segmented button {
  min-height: 44px;
  border: none;
  border-radius: 8px;
  background: transparent;
  font-weight: 600;
}
.segmented button.active {
  background: #5b3a1a;
  color: #fdf3dc;
}
.levels {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.level {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 52px;
  padding: 6px 12px;
  text-align: left;
  background: #fff;
  border: 1.5px solid #e2cfa9;
  border-radius: 10px;
  transition:
    border-color 120ms,
    background-color 120ms;
}
.level:hover {
  border-color: #b08a5a;
}
.level.active {
  border-color: #5b3a1a;
  background: #fbefd5;
  box-shadow: inset 0 0 0 1px #5b3a1a;
}
.level-num {
  flex: none;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-weight: 700;
  background: #eedcb8;
}
.level.active .level-num {
  background: #5b3a1a;
  color: #fdf3dc;
}
.level-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}
.level-name {
  font-weight: 600;
}
.level-desc {
  font-size: 0.85rem;
  opacity: 0.7;
}
.level-stars {
  display: flex;
  gap: 3px;
  flex: none;
}
.level-stars i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #e2cfa9;
}
.level-stars i.on {
  background: #c0392b;
}
.pvp-note {
  margin: 0;
  font-size: 0.92rem;
  opacity: 0.8;
}
.colors {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.color {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  min-height: 72px;
  padding: 8px 4px;
  background: #fff;
  border: 1.5px solid #e2cfa9;
  border-radius: 10px;
}
.color.active {
  border-color: #5b3a1a;
  background: #fbefd5;
  box-shadow: inset 0 0 0 1px #5b3a1a;
}
.swatch {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 2px solid #fdf3dc;
  box-shadow: 0 0 0 1px #6b4a26;
}
.color.red .swatch {
  background: #c62828;
}
.color.black .swatch {
  background: #1a1a1a;
}
.color.random .swatch {
  background: linear-gradient(90deg, #c62828 50%, #1a1a1a 50%);
}
.color-label {
  font-weight: 600;
}
.color-hint {
  font-size: 0.78rem;
  opacity: 0.65;
}
.start {
  /* Dính ở đáy màn hình khi cuộn, để trên điện thoại luôn thấy nút vào ván */
  position: sticky;
  bottom: 10px;
  z-index: 1;
  margin-top: 6px;
  min-height: 52px;
  border: none;
  border-radius: 10px;
  background: #b71c1c;
  color: #fff;
  font-size: 1.15rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  box-shadow: 0 3px 0 #7f1212;
}
.start:hover {
  background: #c62828;
}
.start:active {
  transform: translateY(2px);
  box-shadow: 0 1px 0 #7f1212;
}
.continue {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 12px 16px;
  min-height: 56px;
  text-align: left;
  background: #2e5d34;
  color: #fff;
  border: none;
  border-radius: 12px;
  box-shadow: 0 3px 0 #1d3d22;
}
.continue:hover {
  background: #356b3c;
}
.continue-title {
  font-weight: 700;
}
.continue-detail {
  font-size: 0.85rem;
  opacity: 0.85;
}
.rules {
  background: #fdf6e6;
  border: 1px solid #d9c29a;
  border-radius: 12px;
  padding: 10px 16px;
  font-size: 0.92rem;
}
.rules summary {
  cursor: pointer;
  font-weight: 600;
}
.rules ul {
  margin: 8px 0 2px;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
@media (max-width: 420px) {
  h1 {
    font-size: 1.8rem;
  }
  .hero-piece {
    width: 52px;
    height: 52px;
    font-size: 28px;
  }
  .level-desc {
    font-size: 0.8rem;
  }
}
</style>
