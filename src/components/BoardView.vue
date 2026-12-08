<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import type { Board, Move, Piece, Square } from '../core/types'

const props = withDefaults(
  defineProps<{
    board: Board
    selected?: Square | null
    /** Ô đích của các nước hợp lệ từ quân đang chọn. */
    targets?: Square[]
    lastMove?: Move | null
    /** Ô của tướng đang bị chiếu. */
    checkSquare?: Square | null
    /** true: Đen ở dưới (người chơi cầm Đen). */
    flipped?: boolean
  }>(),
  { selected: null, targets: () => [], lastMove: null, checkSquare: null, flipped: false },
)
const emit = defineEmits<{ squareClick: [sq: Square] }>()

const CELL = 60
const PAD = 40
/** Lề trên/dưới rộng hơn để có chỗ ghi số cột. */
const PAD_Y = 64
const W = PAD * 2 + CELL * 8
const H = PAD_Y * 2 + CELL * 9

// Toạ độ vẽ: lật bàn thì đảo cả hàng lẫn cột (xoay 180°).
const x = (col: number) => PAD + (props.flipped ? 8 - col : col) * CELL
const y = (row: number) => PAD_Y + (props.flipped ? 9 - row : row) * CELL
// Lưới đối xứng nên vẽ theo toạ độ màn hình, không cần lật.
const gx = (col: number) => PAD + col * CELL
const gy = (row: number) => PAD_Y + row * CELL

// Số cột 1–9 tính từ bên phải của mỗi người chơi (khớp với ký hiệu nước đi):
// người ngồi dưới thấy cột 1 ở mép phải, người ngồi trên (nhìn ngược lại) thấy cột 1 ở mép trái.
const bottomFile = (screenCol: number) => 9 - screenCol
const topFile = (screenCol: number) => screenCol + 1

const LABELS: Record<Piece['color'], Record<Piece['type'], string>> = {
  red: { king: '帥', advisor: '仕', elephant: '相', horse: '傌', chariot: '俥', cannon: '炮', pawn: '兵' },
  black: { king: '將', advisor: '士', elephant: '象', horse: '馬', chariot: '車', cannon: '砲', pawn: '卒' },
}

const rows = Array.from({ length: 10 }, (_, i) => i)
const cols = Array.from({ length: 9 }, (_, i) => i)

const same = (a: Square | null | undefined, r: number, c: number) => !!a && a.row === r && a.col === c

const targetMarks = computed(() =>
  props.targets.map((t) => ({ ...t, capture: !!props.board[t.row]?.[t.col] })),
)

// ---- Quân cờ có id ổn định để CSS transition làm quân "trượt" khi đi ----
// Khi bàn cờ thay đổi đúng bằng nước lastMove thì quân giữ id cũ và chỉ đổi vị trí (có animation).
// Các thay đổi khác (undo, ván mới, load FEN) thì đánh id mới, quân hiện ra ngay không trượt.

let nextId = 1
const freshIds = (board: Board): (number | null)[] =>
  board.flatMap((row) => row.map((cell) => (cell ? nextId++ : null)))

const ids = shallowRef<(number | null)[]>(freshIds(props.board))

watch(
  () => props.board,
  (board, prev) => {
    const m = props.lastMove
    const old = ids.value
    const fromIdx = m ? m.from.row * 9 + m.from.col : -1
    const toIdx = m ? m.to.row * 9 + m.to.col : -1
    const movedPiece = m && board[m.to.row]?.[m.to.col]
    const isThatMove =
      m &&
      prev &&
      !board[m.from.row]?.[m.from.col] &&
      movedPiece &&
      prev[m.from.row]?.[m.from.col] === movedPiece &&
      board.every((row, r) => row.every((cell, c) => r * 9 + c === toIdx || r * 9 + c === fromIdx || cell === prev[r]?.[c]))
    if (isThatMove) {
      const next = old.slice()
      next[toIdx] = old[fromIdx] ?? nextId++
      next[fromIdx] = null
      ids.value = next
    } else {
      ids.value = freshIds(board)
    }
  },
)

const pieces = computed(() => {
  const out: { id: number; row: number; col: number; piece: Piece }[] = []
  props.board.forEach((rowCells, row) =>
    rowCells.forEach((piece, col) => {
      const id = ids.value[row * 9 + col]
      if (piece && id != null) out.push({ id, row, col, piece })
    }),
  )
  // Sắp theo id để thứ tự DOM ổn định (Vue không phải di chuyển phần tử => transition chạy mượt)
  return out.sort((a, b) => a.id - b.id)
})
</script>

<template>
  <svg :viewBox="`0 0 ${W} ${H}`" class="board" role="grid" aria-label="Bàn cờ tướng">
    <defs>
      <linearGradient id="wood" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f0d49b" />
        <stop offset="0.5" stop-color="#e6c487" />
        <stop offset="1" stop-color="#dcb576" />
      </linearGradient>
      <radialGradient id="piece-face" cx="0.4" cy="0.35" r="0.75">
        <stop offset="0" stop-color="#fffaf0" />
        <stop offset="0.75" stop-color="#f6e7c6" />
        <stop offset="1" stop-color="#e3cd9f" />
      </radialGradient>
      <filter id="piece-shadow" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="2.5" stdDeviation="2" flood-color="#3a2410" flood-opacity="0.35" />
      </filter>
    </defs>
    <rect x="0" y="0" :width="W" :height="H" fill="url(#wood)" rx="10" />
    <rect :x="gx(0) - 6" :y="gy(0) - 6" :width="CELL * 8 + 12" :height="CELL * 9 + 12" class="frame" />

    <!-- Số cột của mỗi bên -->
    <text v-for="c in cols" :key="'ft' + c" :x="gx(c)" :y="gy(0) - 38" class="file-label">{{ topFile(c) }}</text>
    <text v-for="c in cols" :key="'fb' + c" :x="gx(c)" :y="gy(9) + 50" class="file-label">{{ bottomFile(c) }}</text>

    <!-- Hàng ngang -->
    <line v-for="r in rows" :key="'h' + r" :x1="gx(0)" :x2="gx(8)" :y1="gy(r)" :y2="gy(r)" class="grid" />
    <!-- Cột dọc (bị ngắt ở sông, trừ 2 cột biên) -->
    <template v-for="c in cols" :key="'v' + c">
      <line v-if="c === 0 || c === 8" :x1="gx(c)" :x2="gx(c)" :y1="gy(0)" :y2="gy(9)" class="grid" />
      <template v-else>
        <line :x1="gx(c)" :x2="gx(c)" :y1="gy(0)" :y2="gy(4)" class="grid" />
        <line :x1="gx(c)" :x2="gx(c)" :y1="gy(5)" :y2="gy(9)" class="grid" />
      </template>
    </template>
    <!-- Cung tướng -->
    <line :x1="gx(3)" :y1="gy(0)" :x2="gx(5)" :y2="gy(2)" class="grid" />
    <line :x1="gx(5)" :y1="gy(0)" :x2="gx(3)" :y2="gy(2)" class="grid" />
    <line :x1="gx(3)" :y1="gy(7)" :x2="gx(5)" :y2="gy(9)" class="grid" />
    <line :x1="gx(5)" :y1="gy(7)" :x2="gx(3)" :y2="gy(9)" class="grid" />
    <!-- Sông -->
    <text :x="gx(2)" :y="gy(4.5) + 8" class="river">楚 河</text>
    <text :x="gx(6)" :y="gy(4.5) + 8" class="river">漢 界</text>

    <!-- Nước vừa đi: đánh dấu ô xuất phát và ô đến -->
    <template v-if="lastMove">
      <circle :cx="x(lastMove.from.col)" :cy="y(lastMove.from.row)" :r="CELL * 0.16" class="last-from" />
      <rect
        :x="x(lastMove.to.col) - CELL / 2 + 2"
        :y="y(lastMove.to.row) - CELL / 2 + 2"
        :width="CELL - 4"
        :height="CELL - 4"
        rx="6"
        class="last-to"
      />
    </template>

    <!-- Quân cờ (không nhận click; lớp ô bấm nằm trên cùng) -->
    <g
      v-for="p in pieces"
      :key="p.id"
      class="piece-g"
      :style="{ transform: `translate(${x(p.col)}px, ${y(p.row)}px)` }"
    >
      <circle v-if="same(checkSquare, p.row, p.col)" :r="CELL * 0.5" class="check-glow" />
      <circle
        :r="CELL * 0.43"
        class="piece"
        :class="[p.piece.color, { selected: same(selected, p.row, p.col), 'in-check': same(checkSquare, p.row, p.col) }]"
      />
      <circle :r="CELL * 0.34" class="piece-ring" :class="p.piece.color" />
      <text y="9" class="label" :class="p.piece.color">{{ LABELS[p.piece.color][p.piece.type] }}</text>
    </g>

    <!-- Ô đi được: chấm cho ô trống, vòng tròn cho nước ăn quân -->
    <template v-for="t in targetMarks" :key="'t' + t.row + '-' + t.col">
      <circle v-if="t.capture" :cx="x(t.col)" :cy="y(t.row)" :r="CELL * 0.46" class="target-capture" />
      <circle v-else :cx="x(t.col)" :cy="y(t.row)" :r="CELL * 0.12" class="target-dot" />
    </template>

    <!-- Lớp ô bấm trong suốt -->
    <template v-for="r in rows" :key="'r' + r">
      <circle
        v-for="c in cols"
        :key="'c' + c"
        class="cell"
        :data-square="`${r},${c}`"
        :cx="x(c)"
        :cy="y(r)"
        :r="CELL / 2"
        fill="transparent"
        @click="emit('squareClick', { row: r, col: c })"
      />
    </template>
  </svg>
</template>

<style scoped>
.board {
  width: 100%;
  height: auto;
  user-select: none;
  display: block;
  touch-action: manipulation;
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
.piece-g {
  pointer-events: none;
  transition: transform 200ms ease-out;
}
@media (prefers-reduced-motion: reduce) {
  .piece-g {
    transition: none;
  }
}
.frame {
  fill: none;
  stroke: #5b3a1a;
  stroke-width: 3;
}
.file-label {
  font-size: 17px;
  fill: #7a5530;
  text-anchor: middle;
  font-weight: 600;
}
.piece {
  fill: url(#piece-face);
  stroke: #6b4a26;
  stroke-width: 2;
  filter: url(#piece-shadow);
}
.piece-ring {
  fill: none;
  stroke-width: 1.5;
  opacity: 0.55;
}
.piece-ring.red {
  stroke: #b71c1c;
}
.piece-ring.black {
  stroke: #1a1a1a;
}
.piece.selected {
  stroke: #2e7d32;
  stroke-width: 4;
}
.piece.in-check {
  stroke: #c62828;
  stroke-width: 4;
}
.check-glow {
  fill: rgba(198, 40, 40, 0.35);
}
.label {
  font-size: 26px;
  font-weight: 700;
  text-anchor: middle;
  font-family: 'KaiTi', 'STKaiti', 'Noto Serif SC', 'Songti SC', 'SimSun', serif;
}
.label.red {
  fill: #b71c1c;
}
.label.black {
  fill: #1a1a1a;
}
.last-from {
  fill: none;
  stroke: #1565c0;
  stroke-width: 2.5;
  stroke-dasharray: 4 3;
  pointer-events: none;
}
.last-to {
  fill: rgba(21, 101, 192, 0.18);
  stroke: #1565c0;
  stroke-width: 2;
  pointer-events: none;
}
.target-dot {
  fill: #2e7d32;
  opacity: 0.75;
  pointer-events: none;
}
.target-capture {
  fill: none;
  stroke: #2e7d32;
  stroke-width: 4;
  opacity: 0.85;
  pointer-events: none;
}
</style>
