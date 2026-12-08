<script setup lang="ts">
// Sảnh game: màn hình đầu tiên khi mở web. Chọn chế độ, cấp độ, màu quân rồi vào ván.
// Bố cục: hoành phi (biển hiệu) căn giữa ở trên, bên dưới là 2 thẻ bằng nhau: Luật cơ bản | Thiết lập ván.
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

/** Quân trang trí trôi nhẹ trên nền, đặt ở hai mép để không chồng lên hoành phi (vị trí theo % màn hình). */
const DECOR: { glyph: string; color: Color; x: number; y: number; size: number; delay: number }[] = [
  { glyph: '車', color: 'black', x: 3, y: 34, size: 64, delay: 0 },
  { glyph: '兵', color: 'red', x: 5, y: 78, size: 52, delay: 2.2 },
  { glyph: '仕', color: 'red', x: 4, y: 6, size: 42, delay: 5 },
  { glyph: '炮', color: 'red', x: 92, y: 30, size: 56, delay: 1.5 },
  { glyph: '馬', color: 'black', x: 93, y: 72, size: 66, delay: 3 },
  { glyph: '象', color: 'black', x: 94, y: 6, size: 44, delay: 4 },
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

    <!-- ---- Đầu trang: hoành phi treo + dòng phụ ---- -->
    <header class="masthead">
      <div class="plaque-wrap">
        <!-- Dây treo hai bên, chụm vào một cái đinh ở giữa -->
        <svg class="cords" viewBox="0 0 200 24" preserveAspectRatio="none" aria-hidden="true">
          <path d="M40 24 L100 4 L160 24" />
          <circle cx="100" cy="4" r="3.2" />
        </svg>

        <div class="plaque">
          <!-- Hoạ tiết hồi văn (回纹) chạm ở 4 góc -->
          <svg v-for="pos in ['tl', 'tr', 'bl', 'br']" :key="pos" class="corner" :class="pos" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2 22 V2 H22 M6 22 V6 H18 V14 H10 V10 H14" />
          </svg>

          <span class="hero-piece red" aria-hidden="true">帥</span>
          <h1 id="lobby-title" class="title">Cờ Tướng</h1>
          <span class="hero-piece black" aria-hidden="true">將</span>
        </div>

        <!-- Tua rua hai góc dưới -->
        <svg v-for="side in ['left', 'right']" :key="side" class="tassel" :class="side" viewBox="0 0 16 40" aria-hidden="true">
          <path class="tassel-cord" d="M8 0 V10" />
          <circle class="tassel-knot" cx="8" cy="12" r="3.5" />
          <path class="tassel-fringe" d="M4 15 L3 38 M6 15 L5.5 39 M8 15 L8 40 M10 15 L10.5 39 M12 15 L13 38" />
        </svg>
      </div>

    </header>

    <!-- ---- Hàng dưới: 2 thẻ bằng nhau ---- -->
    <div class="panels">
      <section class="panel rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Luật cơ bản</h2>
        <ul class="rule-list">
          <li v-for="r in RULES" :key="r.name">
            <span class="rule-glyph" aria-hidden="true">{{ r.glyph }}</span>
            <span><b>{{ r.name }}</b> · {{ r.text }}</span>
          </li>
        </ul>
        <p class="rules-win">Chiếu bí hoặc làm đối phương hết nước đi là thắng. Chiếu mãi bị xử thua.</p>
      </section>

      <section class="panel setup" aria-label="Thiết lập ván">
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
                <svg viewBox="0 0 24 24">
                  <path d="M7 10V8a5 5 0 0 1 10 0v2h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2 0h6V8a3 3 0 0 0-6 0z" />
                </svg>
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

        <!-- Hàng cuối: (Tiếp tục ván dở) + Chơi ngay -->
        <div class="actions" :class="{ 'with-continue': savedGame }">
          <button
            v-if="savedGame"
            type="button"
            class="continue"
            :title="`${savedGame.title} · ${savedGame.detail}`"
            @click="emit('continue')"
          >
            <span class="continue-icon" aria-hidden="true">↻</span>
            <span class="continue-text">
              <span class="continue-title">Tiếp tục ván dở</span>
              <span class="continue-detail">{{ savedGame.title }} · {{ savedGame.detail }}</span>
            </span>
          </button>
          <button type="button" class="start" @click="start">
            <svg class="play-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" /></svg>
            Chơi ngay
          </button>
        </div>
      </section>
    </div>
  </section>
</template>

<style scoped>
/*
 * Kích thước trong 2 thẻ dùng đơn vị em theo cỡ chữ của thẻ (--fs), để cả khối co giãn cùng nhau.
 * Màn rộng: --fs phụ thuộc chiều cao màn hình => sảnh vừa khít 1 màn hình, không cuộn.
 */
.lobby {
  --fs: 14px;
  --gold: #e3bf62;
  --gold-dark: #a8812f;
  --lacquer: #7d1712;
  position: relative;
  isolation: isolate;
  width: 100%;
  max-width: 1100px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

/* ---- Nền trang trí ---- */
.decor {
  position: fixed;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  pointer-events: none;
  background:
    radial-gradient(ellipse at 50% 35%, rgba(255, 248, 230, 0.85), rgba(243, 234, 216, 0) 65%),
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
  opacity: 0.12;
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

/* ---- Đầu trang: hoành phi ---- */
.masthead {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 6px;
  width: 100%;
}
.plaque-wrap {
  position: relative;
  padding-top: 18px;
  /* chừa chỗ cho tua rua thòng xuống dưới hoành phi */
  padding-bottom: 30px;
}
.cords {
  position: absolute;
  top: 0;
  left: 8%;
  width: 84%;
  height: 22px;
  overflow: visible;
}
.cords path {
  fill: none;
  stroke: #8a1d16;
  stroke-width: 2.2;
  vector-effect: non-scaling-stroke;
}
.cords circle {
  fill: var(--gold);
  stroke: var(--gold-dark);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}
.plaque {
  position: relative;
  display: flex;
  align-items: center;
  gap: clamp(10px, 2vw, 22px);
  padding: 10px clamp(22px, 4vw, 44px);
  border-radius: 8px;
  /* Gỗ sơn mài đỏ thẫm, có vân gỗ mờ */
  background:
    repeating-linear-gradient(92deg, rgba(0, 0, 0, 0.05) 0 2px, transparent 2px 9px),
    radial-gradient(ellipse at 50% 30%, #a3241b, var(--lacquer) 55%, #560d09);
  border: 3px solid var(--gold);
  /* Viền kép vàng đồng: viền ngoài + một đường mảnh bên trong; khung gỗ nâu bên ngoài cùng */
  box-shadow:
    inset 0 0 0 3px #5a0e0a,
    inset 0 0 0 4.5px var(--gold-dark),
    0 0 0 4px #6b3f17,
    0 0 0 5.5px var(--gold-dark),
    0 8px 18px rgba(60, 20, 10, 0.35);
}
.corner {
  position: absolute;
  width: 20px;
  height: 20px;
  fill: none;
  stroke: var(--gold);
  stroke-width: 2;
}
.corner.tl {
  top: 6px;
  left: 6px;
}
.corner.tr {
  top: 6px;
  right: 6px;
  transform: scaleX(-1);
}
.corner.bl {
  bottom: 6px;
  left: 6px;
  transform: scaleY(-1);
}
.corner.br {
  bottom: 6px;
  right: 6px;
  transform: scale(-1, -1);
}
.title {
  margin: 0;
  padding: 0.05em 0.15em 0.12em;
  font-family: 'Pattaya', 'KaiTi', 'STKaiti', serif;
  font-weight: 400;
  font-size: clamp(2.3rem, 10vw, 3rem);
  line-height: 1.15;
  letter-spacing: 0.02em;
  white-space: nowrap;
  /* Chữ vàng kim, khắc nổi */
  background: linear-gradient(180deg, #fff6c9 0%, #f3cf6b 45%, #c99232 75%, #f0cd70 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  filter: drop-shadow(0 2px 0 #3d0905) drop-shadow(0 4px 5px rgba(0, 0, 0, 0.35));
}
.hero-piece {
  flex: none;
  width: clamp(36px, 9vw, 46px);
  height: clamp(36px, 9vw, 46px);
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: clamp(19px, 4.8vw, 24px);
  font-weight: 700;
  background: radial-gradient(circle at 40% 35%, #fffaf0, #f6e7c6 70%, #e3cd9f);
  border: 2px solid var(--gold-dark);
  box-shadow:
    0 3px 6px rgba(0, 0, 0, 0.35),
    inset 0 0 0 3px #f6e7c6,
    inset 0 0 0 4px currentColor;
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
    transform: translateY(-4px) rotate(var(--tilt));
  }
}
.tassel {
  position: absolute;
  /* treo từ mép dưới hoành phi, nằm trong phần đệm dưới của khối bọc */
  bottom: -4px;
  width: 14px;
  height: 36px;
}
.tassel.left {
  left: 10px;
}
.tassel.right {
  right: 10px;
}
.tassel-cord {
  stroke: var(--gold-dark);
  stroke-width: 1.6;
}
.tassel-knot {
  fill: var(--gold);
  stroke: var(--gold-dark);
}
.tassel-fringe {
  stroke: #9c1f17;
  stroke-width: 1.4;
  stroke-linecap: round;
}

/* ---- Hàng dưới: 2 thẻ cùng kiểu, rộng bằng nhau, cao bằng nhau ---- */
.panels {
  width: 100%;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: clamp(16px, 2.2vw, 32px);
  align-items: stretch;
}
.panel {
  font-size: var(--fs);
  display: flex;
  flex-direction: column;
  gap: 0.6em;
  padding: 1em 1.15em 1.15em;
  background: rgba(253, 246, 230, 0.96);
  border: 1px solid #d9c29a;
  border-radius: 14px;
  box-shadow: 0 10px 28px rgba(58, 36, 16, 0.12);
  min-width: 0;
}
h2 {
  margin: 0.1em 0 0;
  font-size: 0.82em;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  opacity: 0.7;
}
button {
  font: inherit;
  color: inherit;
  cursor: pointer;
}

/* Thẻ luật: các dòng giãn đều theo chiều cao, dòng cách thắng nằm sát đáy */
.rule-list {
  flex: 1;
  margin: 0.2em 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.5em;
  font-size: 1em;
  line-height: 1.4;
}
.rule-list li {
  display: flex;
  align-items: flex-start;
  gap: 0.6em;
}
.rule-glyph {
  flex: none;
  width: 1.75em;
  height: 1.75em;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 0.95em;
  font-weight: 700;
  color: #b71c1c;
  background: #f6e7c6;
  border: 1px solid #b08a5a;
  font-family: 'KaiTi', 'STKaiti', 'Noto Serif SC', 'Songti SC', 'SimSun', serif;
}
.rules-win {
  margin: 0;
  padding-top: 0.6em;
  border-top: 1px dashed #d9c29a;
  font-size: 0.95em;
  font-weight: 600;
}

/* Thẻ thiết lập */
.segmented {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.3em;
  padding: 0.3em;
  background: #eedcb8;
  border-radius: 0.7em;
}
.segmented button {
  min-height: 2.7em;
  border: none;
  border-radius: 0.55em;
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
  gap: 0.45em;
}
.tile {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2em;
  min-height: 5.2em;
  padding: 0.5em 0.15em 0.45em;
  background: #fff;
  border: 1.5px solid #e2cfa9;
  border-radius: 0.7em;
  transition:
    border-color 120ms,
    transform 120ms,
    background-color 120ms;
}
.tile:hover {
  border-color: #b08a5a;
  transform: translateY(-1px);
}
.tile.active {
  border-color: #5b3a1a;
  background: #fbefd5;
  box-shadow: inset 0 0 0 1px #5b3a1a;
}
.tile.active::after {
  content: '';
  position: absolute;
  bottom: -0.55em;
  left: 50%;
  width: 0.7em;
  height: 0.7em;
  background: #fbefd5;
  border-right: 1.5px solid #5b3a1a;
  border-bottom: 1.5px solid #5b3a1a;
  transform: translateX(-50%) rotate(45deg);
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
  top: 0.3em;
  right: 0.3em;
  width: 1.05em;
  height: 1.05em;
}
.tile-lock svg {
  width: 100%;
  height: 100%;
  fill: #8a6a43;
}
.tile-num {
  width: 1.9em;
  height: 1.9em;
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
  font-size: 0.85em;
  font-weight: 700;
  line-height: 1.15;
  text-align: center;
}
.tile-stars {
  display: flex;
  gap: 0.15em;
}
.tile-stars i {
  width: 0.38em;
  height: 0.38em;
  border-radius: 50%;
  background: #e2cfa9;
}
.tile-stars i.on {
  background: #c0392b;
}
.tile-unlock-hint {
  font-size: 0.66em;
  line-height: 1.15;
  text-align: center;
  color: #8a6a43;
  padding: 0 0.15em;
}
.level-desc-box {
  margin: 0.15em 0 0;
  padding: 0.55em 0.85em;
  font-size: 0.92em;
  background: #fbefd5;
  border: 1.5px solid #5b3a1a;
  border-radius: 0.7em;
}
.pvp-note {
  margin: 0;
  font-size: 0.92em;
  opacity: 0.8;
}
.colors {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.45em;
}
.color {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.15em;
  min-height: 4.2em;
  padding: 0.45em 0.3em;
  background: #fff;
  border: 1.5px solid #e2cfa9;
  border-radius: 0.7em;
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
  width: 1.3em;
  height: 1.3em;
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
  font-size: 0.8em;
  opacity: 0.65;
}

/* Hàng nút cuối thẻ: luôn nằm sát đáy */
.actions {
  margin-top: auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.6em;
}
.actions.with-continue {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
}
/* Nút chơi: nổi bật */
.start {
  position: relative;
  min-height: 3.4em;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.55em;
  border: none;
  border-radius: 0.85em;
  background: linear-gradient(180deg, #e0392f, #b71c1c);
  color: #fff;
  font-size: 1.12em;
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
  width: 1.4em;
  height: 1.4em;
  fill: currentColor;
}
.continue {
  display: flex;
  align-items: center;
  gap: 0.7em;
  padding: 0.5em 0.85em;
  min-height: 3.2em;
  text-align: left;
  background: linear-gradient(180deg, #3b7344, #2e5d34);
  color: #fff;
  border: none;
  border-radius: 0.85em;
  box-shadow: 0 3px 0 #1d3d22;
}
.continue:hover {
  filter: brightness(1.07);
}
.continue-icon {
  flex: none;
  width: 2.1em;
  height: 2.1em;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 1.1em;
  background: rgba(255, 255, 255, 0.18);
}
.continue-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.continue-detail {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.continue-title {
  font-weight: 700;
}
.continue-detail {
  font-size: 0.85em;
  opacity: 0.85;
}

/* ---- Màn rộng (≥ 900px) đủ cao: vừa khít 1 màn hình, mọi kích thước co theo chiều cao ---- */
@media (min-width: 900px) and (min-height: 600px) {
  .lobby {
    flex: 1;
    min-height: 0;
    justify-content: center;
    gap: clamp(10px, 2.2vh, 24px);
    --fs: clamp(11.5px, min(1.9vh, 1.25vw), 16.5px);
  }
  .masthead {
    gap: clamp(3px, 0.8vh, 8px);
  }
  .plaque-wrap {
    padding-top: clamp(12px, 2.4vh, 22px);
  }
  .cords {
    height: clamp(14px, 2.6vh, 24px);
  }
  .plaque {
    padding: clamp(4px, 1vh, 12px) clamp(28px, 3.6vw, 56px);
  }
  .title {
    /* khoảng 1,3–1,5 lần cỡ tiêu đề cũ (2.8rem) */
    font-size: clamp(2.6rem, min(4.6vw, 8vh), 4.2rem);
  }
  .hero-piece {
    width: clamp(40px, 7.4vh, 72px);
    height: clamp(40px, 7.4vh, 72px);
    font-size: clamp(21px, 3.9vh, 38px);
  }
  .corner {
    width: clamp(16px, 2.8vh, 26px);
    height: clamp(16px, 2.8vh, 26px);
  }
  /* Cao theo nội dung thẻ cao hơn (thẻ còn lại giãn bằng), cả khối căn giữa màn hình */
  .panels {
    flex: none;
  }
}

/* ---- Màn hẹp (< 900px): 1 cột, cuộn bình thường; thẻ thiết lập lên trước thẻ luật ---- */
@media (max-width: 899px) {
  .lobby {
    max-width: 480px;
    gap: 12px;
  }
  .panels {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
  .setup {
    order: 1;
  }
  .rules {
    order: 2;
  }
  .rule-list {
    justify-content: flex-start;
  }
  /* Điện thoại: hàng nút chơi dính đáy màn hình khi cuộn để luôn thấy */
  .actions {
    position: sticky;
    bottom: 10px;
    z-index: 1;
  }
  .decor-piece {
    opacity: 0.08;
  }
}
/* Điện thoại nhỏ: 2 nút chia đều, ẩn dòng chi tiết của nút Tiếp tục (vẫn có trong title) */
@media (max-width: 480px) {
  .actions.with-continue {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
  .continue-detail {
    display: none;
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
