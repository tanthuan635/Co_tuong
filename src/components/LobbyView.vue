<script setup lang="ts">
// Sảnh game: màn hình đầu tiên khi mở web. Chọn chế độ, cấp độ, màu quân rồi vào ván.
import { computed, ref, watch } from 'vue'
import type { Color } from '../core/types'
import { LEVELS } from '../engine/levels'

export type ColorChoice = Color | 'random'

const props = defineProps<{
  opponent: number
  playerColor: Color
  /** Mô tả ván đang chơi dở (nếu có) để hiện nút "Tiếp tục". */
  savedGame: { title: string; detail: string } | null
  /** Cấp cao nhất đã mở khoá (cấp lớn hơn bị khoá). */
  maxUnlocked: number
}>()
const emit = defineEmits<{ start: [opts: { opponent: number; color: ColorChoice }]; continue: [] }>()

const mode = ref<'ai' | 'pvp'>(props.opponent === 0 ? 'pvp' : 'ai')
const level = ref(props.opponent === 0 ? 1 : Math.min(props.opponent, props.maxUnlocked))
// Tiến độ bị reset (chế độ dev) thì cấp đang chọn có thể bị khoá: lùi về cấp cao nhất đã mở
watch(
  () => props.maxUnlocked,
  (max) => {
    if (level.value > max) level.value = max
  },
)
const isLocked = (lv: number) => lv > props.maxUnlocked
const color = ref<ColorChoice>(props.playerColor)

const DESCRIPTIONS: Record<number, string> = {
  1: 'Mới tập chơi, hay đi hớ quân',
  2: 'Biết bắt quân, chưa nhìn xa',
  3: 'Tính trước vài nước',
  4: 'Nghĩ 2 giây mỗi nước',
  5: 'Fairy-Stockfish, rất mạnh',
}

const levels = computed(() => LEVELS.map((l) => ({ ...l, description: DESCRIPTIONS[l.level] ?? '' })))
const currentLevel = computed(() => levels.value.find((l) => l.level === level.value) ?? levels.value[0]!)

const COLORS: { value: ColorChoice; label: string; hint: string }[] = [
  { value: 'red', label: 'Đỏ', hint: 'Đi trước' },
  { value: 'black', label: 'Đen', hint: 'Đi sau' },
  { value: 'random', label: 'Ngẫu nhiên', hint: 'Bốc thăm' },
]

const RULES: { glyph: string; name: string; text: string }[] = [
  { glyph: '帥', name: 'Tướng', text: 'Đi 1 ô ngang/dọc trong cung. Hai tướng không được đối mặt trống trơn.' },
  { glyph: '仕', name: 'Sĩ', text: 'Đi chéo 1 ô, chỉ trong cung.' },
  { glyph: '相', name: 'Tượng', text: 'Đi chéo 2 ô, không qua sông, bị cản ở mắt tượng.' },
  { glyph: '傌', name: 'Mã', text: 'Đi chữ L, bị cản chân bởi quân sát bên.' },
  { glyph: '俥', name: 'Xe', text: 'Đi thẳng bao xa cũng được.' },
  { glyph: '炮', name: 'Pháo', text: 'Đi như xe; muốn ăn phải nhảy qua đúng 1 quân.' },
  { glyph: '兵', name: 'Tốt', text: 'Chỉ tiến; qua sông rồi được đi ngang.' },
]

/** Quân trang trí trôi nhẹ trên nền (vị trí theo % màn hình). */
const DECOR: { glyph: string; color: Color; x: number; y: number; size: number; delay: number }[] = [
  { glyph: '車', color: 'black', x: 6, y: 12, size: 64, delay: 0 },
  { glyph: '炮', color: 'red', x: 88, y: 10, size: 56, delay: 1.5 },
  { glyph: '馬', color: 'black', x: 92, y: 62, size: 70, delay: 3 },
  { glyph: '兵', color: 'red', x: 4, y: 70, size: 52, delay: 2.2 },
  { glyph: '象', color: 'black', x: 74, y: 84, size: 46, delay: 4 },
  { glyph: '仕', color: 'red', x: 30, y: 4, size: 42, delay: 5 },
]

function start() {
  emit('start', { opponent: mode.value === 'pvp' ? 0 : level.value, color: color.value })
}
</script>

<template>
  <section class="lobby" aria-labelledby="lobby-title">
    <div class="decor" aria-hidden="true">
      <span
        v-for="(d, i) in DECOR"
        :key="i"
        class="decor-piece"
        :class="d.color"
        :style="{
          left: `${d.x}%`,
          top: `${d.y}%`,
          width: `${d.size}px`,
          height: `${d.size}px`,
          fontSize: `${d.size * 0.52}px`,
          animationDelay: `-${d.delay}s`,
        }"
        >{{ d.glyph }}</span
      >
    </div>

    <div class="side">
      <header class="hero">
        <div class="hero-pieces" aria-hidden="true">
          <span class="hero-piece red">帥</span>
          <span class="vs">VS</span>
          <span class="hero-piece black">將</span>
        </div>
        <h1 id="lobby-title">Cờ Tướng</h1>
        <p class="tagline">Đấu trí với máy ngay trên trình duyệt</p>
        <ul class="chips">
          <li>5 cấp độ</li>
          <li>Chơi 2 người</li>
          <li>Miễn phí</li>
        </ul>
      </header>

      <button v-if="savedGame" type="button" class="continue" @click="emit('continue')">
        <span class="continue-icon" aria-hidden="true">↻</span>
        <span class="continue-text">
          <span class="continue-title">Tiếp tục ván đang chơi</span>
          <span class="continue-detail">{{ savedGame.title }} · {{ savedGame.detail }}</span>
        </span>
      </button>

      <section class="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Luật cơ bản</h2>
        <ul>
          <li v-for="r in RULES" :key="r.name">
            <span class="rule-glyph" aria-hidden="true">{{ r.glyph }}</span>
            <span><b>{{ r.name }}</b> · {{ r.text }}</span>
          </li>
        </ul>
        <p class="rules-win">Chiếu bí hoặc làm đối phương hết nước đi là thắng. Chiếu mãi bị xử thua.</p>
      </section>
    </div>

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
        <h2 id="level-label">Cấp độ</h2>
        <div class="level-tiles" role="radiogroup" aria-labelledby="level-label">
          <button
            v-for="l in levels"
            :key="l.level"
            type="button"
            role="radio"
            class="tile"
            :aria-checked="level === l.level"
            :aria-disabled="isLocked(l.level)"
            :disabled="isLocked(l.level)"
            :aria-describedby="level === l.level ? 'level-desc' : undefined"
            :aria-label="isLocked(l.level) ? `Cấp ${l.level} ${l.label}, đang khoá. Thắng cấp ${l.level - 1} để mở` : undefined"
            :class="{ active: level === l.level, locked: isLocked(l.level) }"
            @click="level = l.level"
          >
            <span v-if="isLocked(l.level)" class="tile-lock" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M7 10V8a5 5 0 0 1 10 0v2h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2 0h6V8a3 3 0 0 0-6 0z" /></svg>
            </span>
            <span class="tile-num">{{ l.level }}</span>
            <span class="tile-name">{{ l.label }}</span>
            <span v-if="isLocked(l.level)" class="tile-unlock-hint">Thắng cấp {{ l.level - 1 }} để mở</span>
            <span v-else class="tile-stars" aria-hidden="true">
              <i v-for="n in 5" :key="n" :class="{ on: n <= l.level }"></i>
            </span>
          </button>
        </div>
        <p id="level-desc" class="level-desc-box" aria-live="polite">
          <b>Cấp {{ currentLevel.level }} · {{ currentLevel.label }}:</b> {{ currentLevel.description }}
        </p>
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

      <button type="button" class="start" @click="start">
        <svg class="play-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" /></svg>
        Chơi ngay
      </button>
    </div>
  </section>
</template>

<style scoped>
.lobby {
  position: relative;
  isolation: isolate;
  width: 100%;
  max-width: 760px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 18px;
  align-items: center;
  min-height: calc(100vh - 90px);
  align-content: center;
}

/* ---- Nền trang trí: vân bàn cờ + quân trôi nhẹ ---- */
.decor {
  position: fixed;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  pointer-events: none;
  background:
    radial-gradient(ellipse at 50% 40%, rgba(255, 248, 230, 0.85), rgba(243, 234, 216, 0) 65%),
    repeating-linear-gradient(0deg, rgba(91, 58, 26, 0.07) 0 1px, transparent 1px 56px),
    repeating-linear-gradient(90deg, rgba(91, 58, 26, 0.07) 0 1px, transparent 1px 56px),
    linear-gradient(160deg, #f6ecd6, #ecdcbc);
}
.decor-piece {
  position: absolute;
  display: grid;
  place-items: center;
  border-radius: 50%;
  font-weight: 700;
  opacity: 0.16;
  background: radial-gradient(circle at 40% 35%, #fffaf0, #f0dcb4);
  border: 2px solid #6b4a26;
  font-family: 'KaiTi', 'STKaiti', 'Noto Serif SC', 'Songti SC', 'SimSun', serif;
  animation: float 9s ease-in-out infinite alternate;
}
.decor-piece.red {
  color: #b71c1c;
}
.decor-piece.black {
  color: #1a1a1a;
}
@keyframes float {
  from {
    transform: translateY(-8px) rotate(-6deg);
  }
  to {
    transform: translateY(10px) rotate(6deg);
  }
}

/* ---- Cột trái ---- */
.side {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.hero {
  text-align: center;
}
.hero-pieces {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 12px;
  margin-bottom: 4px;
}
.hero-piece {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 27px;
  font-weight: 700;
  background: radial-gradient(circle at 40% 35%, #fffaf0, #f6e7c6 70%, #e3cd9f);
  border: 2px solid #6b4a26;
  box-shadow:
    0 3px 6px rgba(58, 36, 16, 0.35),
    inset 0 0 0 4px #f6e7c6,
    inset 0 0 0 5px currentColor;
  font-family: 'KaiTi', 'STKaiti', 'Noto Serif SC', 'Songti SC', 'SimSun', serif;
  animation: bob 3.2s ease-in-out infinite;
}
.hero-piece.red {
  color: #b71c1c;
  --tilt: -8deg;
}
.hero-piece.black {
  color: #1a1a1a;
  --tilt: 8deg;
  animation-delay: -1.6s;
}
@keyframes bob {
  0%,
  100% {
    transform: translateY(0) rotate(var(--tilt));
  }
  50% {
    transform: translateY(-5px) rotate(var(--tilt));
  }
}
.vs {
  font-size: 0.8rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #fff;
  background: #5b3a1a;
  padding: 2px 7px;
  border-radius: 999px;
}
h1 {
  margin: 0;
  font-size: 2rem;
  letter-spacing: 0.02em;
  color: #4a2c12;
  text-shadow: 0 2px 0 rgba(255, 250, 235, 0.9);
}
.tagline {
  margin: 2px 0 0;
  opacity: 0.75;
}
.chips {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}
.chips li {
  font-size: 0.78rem;
  font-weight: 600;
  padding: 2px 10px;
  border-radius: 999px;
  background: rgba(255, 250, 235, 0.8);
  border: 1px solid #d9c29a;
  color: #6b4a26;
}

.rules {
  background: rgba(253, 246, 230, 0.92);
  border: 1px solid #d9c29a;
  border-radius: 12px;
  padding: 10px 14px 12px;
}
.rules h2 {
  margin: 0 0 6px;
}
.rules ul {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 0.86rem;
  line-height: 1.35;
}
.rules li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
.rule-glyph {
  flex: none;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 13px;
  font-weight: 700;
  color: #b71c1c;
  background: #f6e7c6;
  border: 1px solid #b08a5a;
  font-family: 'KaiTi', 'STKaiti', 'Noto Serif SC', 'Songti SC', 'SimSun', serif;
}
.rules-win {
  margin: 8px 0 0;
  padding-top: 8px;
  border-top: 1px dashed #d9c29a;
  font-size: 0.86rem;
  font-weight: 600;
}

/* ---- Cột phải: thiết lập ván ---- */
.card {
  background: rgba(253, 246, 230, 0.96);
  border: 1px solid #d9c29a;
  border-radius: 14px;
  padding: 12px 14px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-shadow: 0 10px 28px rgba(58, 36, 16, 0.12);
}
h2 {
  margin: 2px 0 0;
  font-size: 0.78rem;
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
  min-height: 36px;
  border: none;
  border-radius: 8px;
  background: transparent;
  font-weight: 600;
}
.segmented button.active {
  background: #5b3a1a;
  color: #fdf3dc;
}
.level-tiles {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 6px;
}
.tile {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  min-height: 70px;
  padding: 7px 2px 6px;
  background: #fff;
  border: 1.5px solid #e2cfa9;
  border-radius: 10px;
  transition:
    border-color 120ms,
    transform 120ms,
    background-color 120ms;
}
.tile:hover {
  border-color: #b08a5a;
  transform: translateY(-1px);
}
.tile.locked {
  cursor: not-allowed;
  background: #f3ead8;
  border-style: dashed;
  border-color: #cdb894;
}
.tile.locked:hover {
  transform: none;
  border-color: #cdb894;
}
.tile.locked .tile-num,
.tile.locked .tile-name {
  opacity: 0.45;
}
.tile-lock {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 15px;
  height: 15px;
}
.tile-lock svg {
  width: 100%;
  height: 100%;
  fill: #8a6a43;
}
.tile-unlock-hint {
  font-size: 0.62rem;
  line-height: 1.15;
  text-align: center;
  color: #8a6a43;
  padding: 0 2px;
}
.tile.active {
  border-color: #5b3a1a;
  background: #fbefd5;
  box-shadow: inset 0 0 0 1px #5b3a1a;
}
/* Mũi nhọn nhỏ chỉ xuống ô mô tả */
.tile.active::after {
  content: '';
  position: absolute;
  bottom: -8px;
  left: 50%;
  width: 10px;
  height: 10px;
  background: #fbefd5;
  border-right: 1.5px solid #5b3a1a;
  border-bottom: 1.5px solid #5b3a1a;
  transform: translateX(-50%) rotate(45deg);
}
.tile-num {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-weight: 800;
  color: #5b3a1a;
  background: #eedcb8;
}
.tile.active .tile-num {
  color: #fdf3dc;
  background: radial-gradient(circle at 40% 35%, #8a5a2c, #5b3a1a);
}
.tile-name {
  font-size: 0.8rem;
  font-weight: 700;
  line-height: 1.15;
  text-align: center;
}
.tile-stars {
  display: flex;
  gap: 2px;
}
.tile-stars i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #e2cfa9;
}
.tile-stars i.on {
  background: #c0392b;
}
.level-desc-box {
  margin: 2px 0 0;
  padding: 8px 12px;
  font-size: 0.88rem;
  background: #fbefd5;
  border: 1.5px solid #5b3a1a;
  border-radius: 10px;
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
  min-height: 58px;
  padding: 6px 4px;
  background: #fff;
  border: 1.5px solid #e2cfa9;
  border-radius: 10px;
  transition:
    border-color 120ms,
    transform 120ms;
}
.color:hover {
  border-color: #b08a5a;
  transform: translateY(-1px);
}
.color.active {
  border-color: #5b3a1a;
  background: #fbefd5;
  box-shadow: inset 0 0 0 1px #5b3a1a;
}
.swatch {
  width: 18px;
  height: 18px;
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

/* Nút chơi: nổi bật, có hiệu ứng sáng nhẹ */
.start {
  position: sticky;
  bottom: 10px;
  z-index: 1;
  margin-top: 6px;
  min-height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: none;
  border-radius: 12px;
  background: linear-gradient(180deg, #e0392f, #b71c1c);
  color: #fff;
  font-size: 1.15rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  box-shadow:
    0 4px 0 #7f1212,
    0 8px 18px rgba(183, 28, 28, 0.35);
  overflow: hidden;
  transition:
    transform 100ms,
    box-shadow 100ms,
    filter 120ms;
}
.start::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(110deg, transparent 30%, rgba(255, 255, 255, 0.35) 50%, transparent 70%);
  transform: translateX(-100%);
  animation: shine 3.5s ease-in-out infinite;
}
@keyframes shine {
  0%,
  60% {
    transform: translateX(-100%);
  }
  100% {
    transform: translateX(100%);
  }
}
.start:hover {
  filter: brightness(1.06);
}
.start:active {
  transform: translateY(3px);
  box-shadow:
    0 1px 0 #7f1212,
    0 4px 10px rgba(183, 28, 28, 0.3);
}
.play-icon {
  width: 22px;
  height: 22px;
  fill: currentColor;
}

.continue {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  min-height: 48px;
  text-align: left;
  background: linear-gradient(180deg, #3b7344, #2e5d34);
  color: #fff;
  border: none;
  border-radius: 12px;
  box-shadow: 0 3px 0 #1d3d22;
}
.continue:hover {
  filter: brightness(1.07);
}
.continue-icon {
  flex: none;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 1.2rem;
  background: rgba(255, 255, 255, 0.18);
}
.continue-text {
  display: flex;
  flex-direction: column;
}
.continue-title {
  font-weight: 700;
}
.continue-detail {
  font-size: 0.85rem;
  opacity: 0.85;
}

/* ---- Màn hình rộng: to hơn ---- */
@media (min-width: 960px) {
  .lobby {
    max-width: 940px;
    gap: 36px;
  }
  .hero-piece {
    width: 72px;
    height: 72px;
    font-size: 38px;
    box-shadow:
      0 4px 8px rgba(58, 36, 16, 0.35),
      inset 0 0 0 5px #f6e7c6,
      inset 0 0 0 6.5px currentColor;
  }
  h1 {
    font-size: 2.8rem;
  }
  .tagline {
    font-size: 1.1rem;
  }
  .chips li {
    font-size: 0.85rem;
    padding: 3px 12px;
  }
  .rules ul,
  .rules-win {
    font-size: 0.95rem;
  }
  .rule-glyph {
    width: 26px;
    height: 26px;
    font-size: 15px;
  }
  .card {
    padding: 18px 20px 20px;
    gap: 10px;
  }
  h2 {
    font-size: 0.85rem;
  }
  .segmented button {
    min-height: 44px;
    font-size: 1.05rem;
  }
  .color {
    min-height: 74px;
  }
  .tile {
    min-height: 88px;
    gap: 5px;
  }
  .tile-num {
    width: 32px;
    height: 32px;
    font-size: 1.05rem;
  }
  .tile-name {
    font-size: 0.95rem;
  }
  .tile-stars i {
    width: 6px;
    height: 6px;
  }
  .tile-unlock-hint {
    font-size: 0.72rem;
  }
  .tile-lock {
    width: 17px;
    height: 17px;
  }
  .level-desc-box {
    font-size: 0.98rem;
    padding: 10px 14px;
  }
  .color-label {
    font-size: 1.1rem;
  }
  .swatch {
    width: 22px;
    height: 22px;
  }
  .start {
    min-height: 58px;
    font-size: 1.35rem;
  }
  .play-icon {
    width: 26px;
    height: 26px;
  }
}

/* ---- Màn hình hẹp: 1 cột ---- */
@media (max-width: 720px) {
  .lobby {
    grid-template-columns: minmax(0, 1fr);
    max-width: 440px;
    gap: 10px;
    align-items: stretch;
    min-height: 0;
  }
  /* Điện thoại: thiết lập ván lên trước, luật chơi xuống cuối */
  .card {
    order: 1;
  }
  .rules {
    order: 2;
  }
  .side {
    display: contents;
  }
  .hero {
    order: 0;
  }
  .continue {
    order: 0;
  }
  h1 {
    font-size: 1.7rem;
  }
  .hero-piece {
    width: 44px;
    height: 44px;
    font-size: 23px;
  }
  .decor-piece {
    opacity: 0.1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .decor-piece,
  .hero-piece,
  .start::after {
    animation: none;
  }
}
</style>
