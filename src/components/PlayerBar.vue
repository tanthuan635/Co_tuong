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
    <span class="chip" :class="color" aria-hidden="true"></span>
    <span class="name">{{ name }}</span>
    <span v-if="active" class="turn">{{ thinking ? 'đang nghĩ' : 'tới lượt' }}<i v-if="thinking" class="dots"></i></span>
    <span class="captured" :aria-label="`Đã ăn ${captured.length} quân`">
      <span v-for="(t, i) in captured" :key="i" class="cap" :class="opposite(color)">{{ LABELS[opposite(color)][t] }}</span>
    </span>
  </div>
</template>

<style scoped>
.player-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 36px;
  padding: 4px 10px;
  box-sizing: border-box;
  border-radius: 8px;
  border: 1px solid transparent;
  transition: background-color 150ms, border-color 150ms;
}
.player-bar.active {
  background: #fdf6e6;
  border-color: #d9c29a;
}
.chip {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  flex: none;
  border: 2px solid #fdf3dc;
  box-shadow: 0 0 0 1px #6b4a26;
}
.chip.red {
  background: #c62828;
}
.chip.black {
  background: #1a1a1a;
}
.name {
  font-weight: 600;
  white-space: nowrap;
}
.turn {
  font-size: 0.82rem;
  color: #1565c0;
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
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: inline-grid;
  place-items: center;
  font-size: 13px;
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
