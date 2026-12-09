<script setup lang="ts">
// Thanh thông tin một người chơi: tên, màu quân, đang tới lượt, các quân đã ăn được.
import type { Color, PieceType } from '../core/types'

defineProps<{
  name: string
  color: Color
  /** Đang tới lượt bên này. */
  active: boolean
  thinking?: boolean
  /** Quân của đối phương mà bên này đã ăn, theo thứ tự giá trị. */
  captured: PieceType[]
}>()

const LABELS: Record<Color, Record<PieceType, string>> = {
  red: { king: '帥', advisor: '仕', elephant: '相', horse: '傌', chariot: '俥', cannon: '炮', pawn: '兵' },
  black: { king: '將', advisor: '士', elephant: '象', horse: '馬', chariot: '車', cannon: '砲', pawn: '卒' },
}
const opposite = (c: Color): Color => (c === 'red' ? 'black' : 'red')
</script>

<template>
  <div class="player-bar" :class="{ active }">
    <span class="chip" :class="color" aria-hidden="true">{{ LABELS[color].king }}</span>
    <span class="name">{{ name }}</span>
    <span v-if="active" class="turn">{{ thinking ? 'đang nghĩ' : 'tới lượt' }}<i v-if="thinking" class="dots"></i></span>
    <span class="captured" :aria-label="`Đã ăn ${captured.length} quân`">
      <span v-for="(t, i) in captured" :key="i" class="cap" :class="opposite(color)">{{ LABELS[opposite(color)][t] }}</span>
    </span>
  </div>
</template>

<style scoped>
/* Biển gỗ nhỏ; bên đang tới lượt thì sẫm màu gỗ, viền vàng, phát sáng nhẹ */
.player-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 40px;
  padding: 4px 10px;
  box-sizing: border-box;
  border-radius: 8px;
  background: linear-gradient(180deg, #f8eed6, #eddcb8);
  border: 1px solid #d3b98a;
  color: #4a2a10;
  transition:
    background-color 200ms,
    border-color 200ms,
    box-shadow 200ms,
    color 200ms;
}
.player-bar.active {
  background:
    repeating-linear-gradient(92deg, rgba(0, 0, 0, 0.06) 0 2px, transparent 2px 8px),
    linear-gradient(180deg, #7a4f26, #4e2f13);
  border-color: #e3bf62;
  color: #fdf3dc;
  box-shadow:
    inset 0 1px 0 rgba(255, 230, 180, 0.3),
    0 0 0 2px rgba(227, 191, 98, 0.35),
    0 4px 10px rgba(60, 30, 10, 0.25);
}
.chip {
  flex: none;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 15px;
  font-weight: 700;
  background: radial-gradient(circle at 40% 35%, #fffaf0, #f6e7c6 70%, #e3cd9f);
  border: 1.5px solid #a8812f;
  box-shadow:
    0 2px 3px rgba(0, 0, 0, 0.3),
    inset 0 0 0 2px #f6e7c6,
    inset 0 0 0 3px currentColor;
  font-family: 'KaiTi', 'STKaiti', 'Noto Serif SC', 'Songti SC', 'SimSun', serif;
}
.chip.red {
  color: #b71c1c;
}
.chip.black {
  color: #1a1a1a;
}
.name {
  font-weight: 600;
  white-space: nowrap;
}
.turn {
  font-size: 0.78rem;
  font-weight: 600;
  color: #f3cf6b;
  white-space: nowrap;
}
.dots::after {
  content: '';
  display: inline-block;
  width: 1.2em;
  text-align: left;
  animation: dots 1.2s steps(4, end) infinite;
}
@keyframes dots {
  0% {
    content: '';
  }
  25% {
    content: '.';
  }
  50% {
    content: '..';
  }
  75% {
    content: '...';
  }
}
.captured {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 2px;
  margin-left: auto;
  min-width: 0;
}
.cap {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  display: inline-grid;
  place-items: center;
  font-size: 11px;
  font-weight: 700;
  background: #f6e7c6;
  border: 1px solid #b08a5a;
  font-family: 'KaiTi', 'STKaiti', 'Noto Serif SC', 'Songti SC', 'SimSun', serif;
}
.cap.red {
  color: #b71c1c;
}
.cap.black {
  color: #1a1a1a;
}
@media (prefers-reduced-motion: reduce) {
  .dots::after {
    animation: none;
    content: '...';
  }
}
</style>
