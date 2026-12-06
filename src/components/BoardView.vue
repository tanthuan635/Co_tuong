<script setup lang="ts">
import type { Board, Piece, Square } from '../core/types'

defineProps<{ board: Board; selected: Square | null }>()
const emit = defineEmits<{ squareClick: [sq: Square] }>()

const CELL = 60
const PAD = 40
const W = PAD * 2 + CELL * 8
const H = PAD * 2 + CELL * 9
const x = (col: number) => PAD + col * CELL
const y = (row: number) => PAD + row * CELL

const LABELS: Record<Piece['color'], Record<Piece['type'], string>> = {
  red: { king: '帥', advisor: '仕', elephant: '相', horse: '傌', chariot: '俥', cannon: '炮', pawn: '兵' },
  black: { king: '將', advisor: '士', elephant: '象', horse: '馬', chariot: '車', cannon: '砲', pawn: '卒' },
}

const rows = Array.from({ length: 10 }, (_, i) => i)
const cols = Array.from({ length: 9 }, (_, i) => i)
</script>

<template>
  <svg :viewBox="`0 0 ${W} ${H}`" class="board">
    <rect x="0" y="0" :width="W" :height="H" fill="#e8c88a" rx="8" />

    <!-- Hàng ngang -->
    <line v-for="r in rows" :key="'h' + r" :x1="x(0)" :x2="x(8)" :y1="y(r)" :y2="y(r)" class="grid" />
    <!-- Cột dọc (bị ngắt ở sông, trừ 2 cột biên) -->
    <template v-for="c in cols" :key="'v' + c">
      <line v-if="c === 0 || c === 8" :x1="x(c)" :x2="x(c)" :y1="y(0)" :y2="y(9)" class="grid" />
      <template v-else>
        <line :x1="x(c)" :x2="x(c)" :y1="y(0)" :y2="y(4)" class="grid" />
        <line :x1="x(c)" :x2="x(c)" :y1="y(5)" :y2="y(9)" class="grid" />
      </template>
    </template>
    <!-- Cung tướng -->
    <line :x1="x(3)" :y1="y(0)" :x2="x(5)" :y2="y(2)" class="grid" />
    <line :x1="x(5)" :y1="y(0)" :x2="x(3)" :y2="y(2)" class="grid" />
    <line :x1="x(3)" :y1="y(7)" :x2="x(5)" :y2="y(9)" class="grid" />
    <line :x1="x(5)" :y1="y(7)" :x2="x(3)" :y2="y(9)" class="grid" />
    <!-- Sông -->
    <text :x="x(2)" :y="y(4.5) + 8" class="river">楚 河</text>
    <text :x="x(6)" :y="y(4.5) + 8" class="river">漢 界</text>

    <!-- Ô bấm được + quân cờ -->
    <template v-for="r in rows" :key="'r' + r">
      <g v-for="c in cols" :key="'c' + c" class="cell" @click="emit('squareClick', { row: r, col: c })">
        <circle :cx="x(c)" :cy="y(r)" :r="CELL / 2" fill="transparent" />
        <template v-if="board[r]?.[c]">
          <circle
            :cx="x(c)"
            :cy="y(r)"
            :r="CELL * 0.42"
            class="piece"
            :class="{ selected: selected?.row === r && selected?.col === c }"
          />
          <text :x="x(c)" :y="y(r) + 9" class="label" :class="board[r]![c]!.color">
            {{ LABELS[board[r]![c]!.color][board[r]![c]!.type] }}
          </text>
        </template>
      </g>
    </template>
  </svg>
</template>

<style scoped>
.board {
  width: min(560px, 95vw);
  user-select: none;
}
.grid {
  stroke: #5b3a1a;
  stroke-width: 1.5;
}
.river {
  font-size: 26px;
  fill: #5b3a1a;
  text-anchor: middle;
}
.cell {
  cursor: pointer;
}
.piece {
  fill: #fdf3dc;
  stroke: #5b3a1a;
  stroke-width: 2;
}
.piece.selected {
  stroke: #2e7d32;
  stroke-width: 4;
}
.label {
  font-size: 26px;
  font-weight: 700;
  text-anchor: middle;
  pointer-events: none;
}
.label.red {
  fill: #b71c1c;
}
.label.black {
  fill: #1a1a1a;
}
</style>
