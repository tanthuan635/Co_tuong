<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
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
    /** Tăng lên khi bàn cờ đổi không phải do đi quân (vd. đi lại): quân hiện ngay ở chỗ mới, không trượt. */
    resetKey?: number
  }>(),
  { selected: null, targets: () => [], lastMove: null, checkSquare: null, flipped: false, resetKey: 0 },
)
const emit = defineEmits<{
  squareClick: [sq: Square]
  /** Một nước đi thật vừa bắt đầu trượt (không phát khi load FEN, ván mới, vào lại ván). */
  moveAnimated: [info: { capture: boolean; check: boolean }]
}>()

const CELL = 60
const PAD = 40
/** Lề trên/dưới rộng hơn để có chỗ ghi số cột. */
const PAD_Y = 64
const W = PAD * 2 + CELL * 8
const H = PAD_Y * 2 + CELL * 9
const R = CELL * 0.43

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

/** Dấu góc truyền thống ở vị trí đặt pháo và tốt (chỉ vẽ phía trong bàn ở cột biên). */
const markerPath = (() => {
  const pts: [number, number][] = [
    [2, 1], [2, 7], [7, 1], [7, 7],
    [3, 0], [3, 2], [3, 4], [3, 6], [3, 8],
    [6, 0], [6, 2], [6, 4], [6, 6], [6, 8],
  ]
  const g = 5
  const l = 10
  let d = ''
  for (const [r, c] of pts) {
    const cx = gx(c)
    const cy = gy(r)
    for (const sx of [-1, 1]) {
      if ((c === 0 && sx < 0) || (c === 8 && sx > 0)) continue
      for (const sy of [-1, 1]) {
        const px = cx + sx * g
        const py = cy + sy * g
        d += `M${px + sx * l} ${py} H${px} V${py + sy * l} `
      }
    }
  }
  return d
})()

/** Khung góc đỏ đánh dấu ô vừa tới. */
const bracketPath = (cx: number, cy: number) => {
  const h = CELL / 2 - 2
  const l = 11
  let d = ''
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const px = cx + sx * h
      const py = cy + sy * h
      d += `M${px - sx * l} ${py} H${px} V${py - sy * l} `
    }
  return d
}

// ---- Quân cờ có id ổn định để CSS transition làm quân "trượt" khi đi ----
// Khi bàn cờ thay đổi đúng bằng nước lastMove thì quân giữ id cũ và chỉ đổi vị trí (có animation).
// Các thay đổi khác (ván mới, load FEN, đổi màu) thì đánh id mới, quân hiện ra ngay không trượt.

let nextId = 1
const freshIds = (board: Board): (number | null)[] =>
  board.flatMap((row) => row.map((cell) => (cell ? nextId++ : null)))

const ids = shallowRef<(number | null)[]>(freshIds(props.board))
let lastResetKey = props.resetKey

/** Quân vừa bị ăn: vẽ thêm một lúc rồi bay ra khỏi bàn. */
const ghosts = ref<{ id: number; row: number; col: number; piece: Piece }[]>([])
/** Tăng mỗi nước đi thật, dùng làm key để vệt nước đi và dấu "Chiếu!" chạy lại hoạt cảnh. */
const moveSerial = ref(0)
const checkStamp = ref<number | null>(null)
const timers = new Set<number>()
const later = (fn: () => void, ms: number) => {
  const t = window.setTimeout(() => {
    timers.delete(t)
    fn()
  }, ms)
  timers.add(t)
}
onBeforeUnmount(() => timers.forEach((t) => window.clearTimeout(t)))

watch(
  () => props.board,
  (board, prev) => {
    // Đi lại (resetKey đổi): không coi là nước đi, quân hiện ngay ở vị trí cũ
    const reset = props.resetKey !== lastResetKey
    lastResetKey = props.resetKey
    const m = props.lastMove
    const old = ids.value
    const fromIdx = m ? m.from.row * 9 + m.from.col : -1
    const toIdx = m ? m.to.row * 9 + m.to.col : -1
    const movedPiece = m && board[m.to.row]?.[m.to.col]
    const isThatMove =
      !reset &&
      m &&
      prev &&
      !board[m.from.row]?.[m.from.col] &&
      movedPiece &&
      prev[m.from.row]?.[m.from.col] === movedPiece &&
      board.every((row, r) => row.every((cell, c) => r * 9 + c === toIdx || r * 9 + c === fromIdx || cell === prev[r]?.[c]))
    if (isThatMove) {
      const next = old.slice()
      const victim = prev[m.to.row]?.[m.to.col]
      const victimId = old[toIdx]
      if (victim && victimId != null) {
        ghosts.value = [...ghosts.value, { id: victimId, row: m.to.row, col: m.to.col, piece: victim }]
        later(() => (ghosts.value = ghosts.value.filter((g) => g.id !== victimId)), 750)
      }
      next[toIdx] = old[fromIdx] ?? nextId++
      next[fromIdx] = null
      ids.value = next
      moveSerial.value++
      emit('moveAnimated', { capture: !!victim, check: !!props.checkSquare })
      if (props.checkSquare) {
        const key = moveSerial.value
        checkStamp.value = key
        later(() => {
          if (checkStamp.value === key) checkStamp.value = null
        }, 1400)
      }
    } else {
      ids.value = freshIds(board)
      ghosts.value = []
      checkStamp.value = null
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
        <stop offset="0" stop-color="#f2d59c" />
        <stop offset="0.5" stop-color="#e5c084" />
        <stop offset="1" stop-color="#d8ad6c" />
      </linearGradient>
      <!-- Vân gỗ: nhiễu kéo dài theo chiều dọc, nhuộm nâu, phủ mờ lên mặt bàn -->
      <filter id="wood-grain" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.006 0.16" numOctaves="3" seed="11" />
        <feColorMatrix values="0 0 0 0 0.42  0 0 0 0 0.25  0 0 0 0 0.1  1.6 0 0 0 -0.62" />
      </filter>
      <radialGradient id="piece-face" cx="0.4" cy="0.35" r="0.75">
        <stop offset="0" stop-color="#fffaf0" />
        <stop offset="0.7" stop-color="#f5e4c0" />
        <stop offset="1" stop-color="#e0c793" />
      </radialGradient>
      <linearGradient id="piece-side" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#c49a5c" />
        <stop offset="1" stop-color="#7d5527" />
      </linearGradient>
      <filter id="piece-shadow" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="3" />
      </filter>
    </defs>
    <rect x="0" y="0" :width="W" :height="H" fill="url(#wood)" rx="4" />
    <rect x="0" y="0" :width="W" :height="H" filter="url(#wood-grain)" opacity="0.4" rx="4" />
    <!-- Khung kép -->
    <rect :x="gx(0) - 9" :y="gy(0) - 9" :width="CELL * 8 + 18" :height="CELL * 9 + 18" class="frame" />
    <rect :x="gx(0) - 4" :y="gy(0) - 4" :width="CELL * 8 + 8" :height="CELL * 9 + 8" class="frame-thin" />
    <!-- Sông hơi sẫm màu -->
    <rect :x="gx(0)" :y="gy(4)" :width="CELL * 8" :height="CELL" class="river-band" />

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
    <path :d="markerPath" class="marker" />
    <!-- Sông -->
    <text :x="gx(2)" :y="gy(4.5) + 10" class="river">楚 河</text>
    <text :x="gx(6)" :y="gy(4.5) + 10" class="river">漢 界</text>

    <!-- Nước vừa đi: vệt từ ô đi tới ô đến, vòng chấm ở ô cũ, khung góc ở ô mới -->
    <template v-if="lastMove">
      <line
        :key="'trail' + moveSerial"
        :x1="x(lastMove.from.col)"
        :y1="y(lastMove.from.row)"
        :x2="x(lastMove.to.col)"
        :y2="y(lastMove.to.row)"
        pathLength="1"
        class="trail"
      />
      <circle :cx="x(lastMove.from.col)" :cy="y(lastMove.from.row)" :r="CELL * 0.16" class="last-from" />
      <path :key="'br' + moveSerial" :d="bracketPath(x(lastMove.to.col), y(lastMove.to.row))" class="last-to" />
    </template>

    <!-- Quân vừa bị ăn bay ra -->
    <g
      v-for="g in ghosts"
      :key="'ghost' + g.id"
      class="ghost-pos"
      :style="{ transform: `translate(${x(g.col)}px, ${y(g.row)}px)` }"
    >
      <g class="ghost">
        <circle :r="R" cy="4" fill="url(#piece-side)" />
        <circle :r="R" class="piece" />
        <circle :r="CELL * 0.35" class="piece-ring" :class="g.piece.color" />
        <text y="10" class="label" :class="g.piece.color">{{ LABELS[g.piece.color][g.piece.type] }}</text>
      </g>
    </g>

    <!-- Quân cờ (không nhận click; lớp ô bấm nằm trên cùng) -->
    <g
      v-for="p in pieces"
      :key="p.id"
      class="piece-g"
      :style="{ transform: `translate(${x(p.col)}px, ${y(p.row)}px)` }"
    >
      <circle v-if="same(checkSquare, p.row, p.col)" :r="CELL * 0.52" class="check-glow" />
      <circle :r="R" cy="6" class="ground" :class="{ lifted: same(selected, p.row, p.col) }" />
      <g
        class="piece-body"
        :class="{
          lifted: same(selected, p.row, p.col),
          landed: !!lastMove && same(lastMove.to, p.row, p.col),
        }"
      >
        <!-- Cạnh quân (độ dày) -->
        <circle :r="R" cy="4" fill="url(#piece-side)" />
        <circle
          :r="R"
          class="piece"
          :class="{ selected: same(selected, p.row, p.col), 'in-check': same(checkSquare, p.row, p.col) }"
        />
        <circle :r="CELL * 0.35" class="piece-ring" :class="p.piece.color" />
        <circle :r="CELL * 0.32" class="piece-ring-inner" :class="p.piece.color" />
        <text y="11" class="label-hi">{{ LABELS[p.piece.color][p.piece.type] }}</text>
        <text y="10" class="label" :class="p.piece.color">{{ LABELS[p.piece.color][p.piece.type] }}</text>
      </g>
    </g>

    <!-- Ô đi được: chấm cho ô trống, vòng tròn cho nước ăn quân -->
    <template v-for="t in targetMarks" :key="'t' + t.row + '-' + t.col">
      <circle v-if="t.capture" :cx="x(t.col)" :cy="y(t.row)" :r="CELL * 0.47" class="target-capture" />
      <circle v-else :cx="x(t.col)" :cy="y(t.row)" :r="CELL * 0.12" class="target-dot" />
    </template>

    <!-- Dấu "Chiếu!" đóng lên giữa bàn -->
    <g v-if="checkStamp !== null" :key="'chk' + checkStamp" class="check-stamp-pos" :transform="`translate(${W / 2} ${H / 2})`">
      <g class="check-stamp">
        <rect x="-110" y="-44" width="220" height="88" rx="10" class="stamp-box" />
        <rect x="-102" y="-36" width="204" height="72" rx="6" class="stamp-inner" />
        <text y="17" class="stamp-text">Chiếu!</text>
      </g>
    </g>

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
  stroke: #4a2a10;
  stroke-width: 1.6;
}
.marker {
  fill: none;
  stroke: #4a2a10;
  stroke-width: 1.5;
}
.frame {
  fill: none;
  stroke: #4a2a10;
  stroke-width: 3.5;
}
.frame-thin {
  fill: none;
  stroke: #4a2a10;
  stroke-width: 1.2;
}
.river-band {
  fill: rgba(120, 75, 25, 0.07);
}
.river {
  font-size: 30px;
  fill: #5b3a1a;
  fill-opacity: 0.85;
  text-anchor: middle;
  letter-spacing: 6px;
  font-family: 'KaiTi', 'STKaiti', 'Noto Serif SC', 'Songti SC', 'SimSun', serif;
}
.cell {
  cursor: pointer;
}
.file-label {
  font-size: 17px;
  fill: #6b4520;
  text-anchor: middle;
  font-weight: 600;
}

/* ---- Quân cờ: đĩa gỗ dày, mặt ngà, viền khắc kép ---- */
.piece-g {
  pointer-events: none;
  transition: transform 200ms ease-out;
}
.ground {
  fill: #2a1606;
  opacity: 0.35;
  filter: url(#piece-shadow);
  transition:
    opacity 150ms,
    transform 150ms;
}
.ground.lifted {
  opacity: 0.22;
  transform: translateY(4px) scale(1.08);
}
.piece-body {
  transition: transform 150ms ease-out;
}
/* Chọn quân: nhấc lên */
.piece-body.lifted {
  transform: translateY(-6px) scale(1.06);
}
/* Đặt xuống: nhấc lên trong lúc trượt rồi nảy nhẹ khi chạm bàn */
.piece-body.landed {
  animation: land 380ms ease-out;
}
@keyframes land {
  0% {
    transform: translateY(-6px) scale(1.06);
  }
  50% {
    transform: translateY(-6px) scale(1.06);
  }
  75% {
    transform: translateY(1px) scale(0.97);
  }
  100% {
    transform: none;
  }
}
.piece {
  fill: url(#piece-face);
  stroke: #7a5328;
  stroke-width: 1.5;
}
.piece-ring {
  fill: none;
  stroke-width: 2;
  opacity: 0.75;
}
.piece-ring-inner {
  fill: none;
  stroke-width: 0.8;
  opacity: 0.45;
}
.piece-ring.red,
.piece-ring-inner.red {
  stroke: #a31c14;
}
.piece-ring.black,
.piece-ring-inner.black {
  stroke: #1a1a1a;
}
.piece.selected {
  stroke: #d99a1e;
  stroke-width: 3.5;
}
.piece.in-check {
  stroke: #c62828;
  stroke-width: 3.5;
}
.check-glow {
  fill: rgba(198, 40, 40, 0.4);
  animation: check-pulse 1s ease-in-out infinite;
  transform-box: fill-box;
  transform-origin: center;
}
@keyframes check-pulse {
  50% {
    opacity: 0.35;
    transform: scale(1.12);
  }
}
.label,
.label-hi {
  font-size: 27px;
  font-weight: 700;
  text-anchor: middle;
  font-family: 'KaiTi', 'STKaiti', 'Noto Serif SC', 'Songti SC', 'SimSun', serif;
}
/* Nét chữ khắc: bóng sáng lệch xuống 1px */
.label-hi {
  fill: rgba(255, 255, 255, 0.75);
}
.label.red {
  fill: #a31c14;
}
.label.black {
  fill: #1a1a1a;
}

/* Quân bị ăn: bật lên, xoay, mờ đi */
.ghost {
  animation: captured 600ms ease-in 120ms forwards;
}
@keyframes captured {
  30% {
    transform: translateY(-14px) scale(1.12) rotate(-8deg);
    opacity: 1;
  }
  100% {
    transform: translate(18px, -46px) scale(0.6) rotate(28deg);
    opacity: 0;
  }
}

/* ---- Nước vừa đi ---- */
.trail {
  stroke: #c0392b;
  stroke-width: 7;
  stroke-linecap: round;
  stroke-dasharray: 1;
  stroke-dashoffset: 0;
  opacity: 0.22;
  pointer-events: none;
  animation: trail 520ms ease-out;
}
@keyframes trail {
  from {
    stroke-dashoffset: 1;
    opacity: 0.55;
  }
  60% {
    opacity: 0.45;
  }
}
.last-from {
  fill: none;
  stroke: #b3241a;
  stroke-width: 2.2;
  stroke-dasharray: 4 3;
  opacity: 0.8;
  pointer-events: none;
}
.last-to {
  fill: none;
  stroke: #b3241a;
  stroke-width: 3;
  stroke-linecap: round;
  pointer-events: none;
  transform-box: fill-box;
  transform-origin: center;
  animation: bracket-in 300ms ease-out 150ms backwards;
}
@keyframes bracket-in {
  from {
    opacity: 0;
    transform: scale(1.35);
  }
}

/* ---- Ô đi được ---- */
.target-dot,
.target-capture {
  pointer-events: none;
  transform-box: fill-box;
  transform-origin: center;
  animation: pop 160ms ease-out;
}
@keyframes pop {
  from {
    transform: scale(0);
  }
}
.target-dot {
  fill: #2e7d32;
  fill-opacity: 0.8;
  stroke: #f6ead0;
  stroke-width: 2;
}
.target-capture {
  fill: none;
  stroke: #c62828;
  stroke-width: 4;
  stroke-dasharray: 8 5;
  opacity: 0.9;
}

/* ---- Dấu "Chiếu!" ---- */
.check-stamp {
  pointer-events: none;
  animation: stamp 1400ms ease-out forwards;
}
@keyframes stamp {
  0% {
    opacity: 0;
    transform: scale(2.2) rotate(-14deg);
  }
  14% {
    opacity: 1;
    transform: scale(0.94) rotate(-8deg);
  }
  22% {
    transform: scale(1) rotate(-8deg);
  }
  75% {
    opacity: 1;
    transform: scale(1) rotate(-8deg);
  }
  100% {
    opacity: 0;
    transform: scale(1.05) rotate(-8deg);
  }
}
.stamp-box {
  fill: rgba(179, 36, 26, 0.92);
}
.stamp-inner {
  fill: none;
  stroke: #fff3d6;
  stroke-width: 3;
}
.stamp-text {
  font-family: 'Pattaya', 'KaiTi', serif;
  font-size: 50px;
  fill: #fff3d6;
  text-anchor: middle;
}

@media (prefers-reduced-motion: reduce) {
  .piece-g,
  .piece-body,
  .ground {
    transition: none;
  }
  .piece-body.landed,
  .ghost,
  .trail,
  .last-to,
  .target-dot,
  .target-capture,
  .check-glow {
    animation: none;
  }
  .ghost {
    display: none;
  }
  .check-stamp {
    animation: none;
    transform: rotate(-8deg);
  }
}
</style>
