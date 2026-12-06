<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import BoardView from './components/BoardView.vue'
import FenPanel from './components/FenPanel.vue'
import { moveToUci, toFen } from './core/fen'
import { createGame, currentPosition, gameResult, lastMove, playMove, undo, type Game } from './core/game'
import { findKing, isInCheck, legalMovesFrom } from './core/rules'
import type { Color, Square } from './core/types'

// Bước 2: hai người chơi trên cùng một máy.
const game = shallowRef<Game>(createGame())
const selected = ref<Square | null>(null)
/** Bên ngồi phía dưới bàn cờ. */
const bottomColor = ref<Color>('red')

const position = computed(() => currentPosition(game.value))
const result = computed(() => gameResult(game.value))
const isOver = computed(() => result.value.status !== 'ongoing')
const inCheck = computed(() => isInCheck(position.value, position.value.turn))

const selectedMoves = computed(() => (selected.value ? legalMovesFrom(position.value, selected.value) : []))
const targets = computed(() => selectedMoves.value.map((m) => m.to))
const checkSquare = computed(() => (inCheck.value ? findKing(position.value.board, position.value.turn) : null))
const last = computed(() => lastMove(game.value))

const colorName = (c: Color) => (c === 'red' ? 'Đỏ' : 'Đen')

const statusText = computed(() => {
  const r = result.value
  switch (r.status) {
    case 'ongoing':
      return `Lượt: ${colorName(position.value.turn)}`
    case 'checkmate':
      return `Chiếu bí! ${colorName(r.winner)} thắng`
    case 'stalemate':
      return `${colorName(position.value.turn)} hết nước đi. ${colorName(r.winner)} thắng`
    case 'draw':
      return r.reason === 'repetition' ? 'Hoà: lặp lại cùng thế cờ 3 lần' : 'Hoà: 50 nước không ăn quân'
  }
})

function onSquareClick(sq: Square) {
  if (isOver.value) return

  // Bấm vào ô đi được -> đi quân
  const move = selectedMoves.value.find((m) => m.to.row === sq.row && m.to.col === sq.col)
  if (move) {
    game.value = playMove(game.value, move)
    selected.value = null
    return
  }

  // Bấm vào quân của bên đang đi -> chọn (bấm lại lần nữa thì bỏ chọn)
  const piece = position.value.board[sq.row]?.[sq.col]
  const reselect = selected.value?.row === sq.row && selected.value?.col === sq.col
  selected.value = piece && piece.color === position.value.turn && !reselect ? sq : null
}

function onUndo() {
  game.value = undo(game.value)
  selected.value = null
}

function onNewGame() {
  game.value = createGame()
  selected.value = null
}

// ---- Công cụ dev: nhập/xuất FEN ----
const isDev = import.meta.env.DEV
const fenPanel = ref<InstanceType<typeof FenPanel> | null>(null)
const currentFen = computed(() => toFen(position.value))

function onLoadFen(fen: string) {
  try {
    const g = createGame(fen)
    const board = currentPosition(g).board
    if (!findKing(board, 'red') || !findKing(board, 'black')) throw new Error('Thiếu tướng')
    game.value = g
    selected.value = null
  } catch (e) {
    fenPanel.value?.setError(e instanceof Error ? e.message : String(e))
  }
}
</script>

<template>
  <main class="app">
    <h1>Cờ Tướng</h1>

    <div class="status" :class="{ over: isOver }">
      <span>{{ statusText }}</span>
      <span v-if="!isOver && inCheck" class="check-badge">Chiếu!</span>
    </div>

    <BoardView
      :board="position.board"
      :selected="selected"
      :targets="targets"
      :last-move="last"
      :check-square="checkSquare"
      :flipped="bottomColor === 'black'"
      @square-click="onSquareClick"
    />

    <div class="controls">
      <button type="button" :disabled="game.moves.length === 0" @click="onUndo">Đi lại</button>
      <button type="button" @click="onNewGame">Ván mới</button>
      <div class="side-picker" role="group" aria-label="Cầm quân">
        <span>Cầm quân:</span>
        <button type="button" :class="{ active: bottomColor === 'red' }" @click="bottomColor = 'red'">Đỏ</button>
        <button type="button" :class="{ active: bottomColor === 'black' }" @click="bottomColor = 'black'">Đen</button>
      </div>
    </div>

    <p class="info">
      Nước thứ {{ position.fullmoveNumber }}
      <template v-if="last"> · vừa đi {{ moveToUci(last) }}</template>
    </p>

    <FenPanel v-if="isDev" ref="fenPanel" :fen="currentFen" @load="onLoadFen" />
  </main>
</template>

<style>
body {
  margin: 0;
  font-family: system-ui, sans-serif;
  background: #f3ead8;
  color: #3a2a1a;
}
.app {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 16px;
}
h1 {
  margin: 0;
}
.status {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 32px;
  font-size: 1.15rem;
  font-weight: 600;
}
.status.over {
  color: #8a1c1c;
}
.check-badge {
  background: #c62828;
  color: #fff;
  padding: 2px 12px;
  border-radius: 999px;
  animation: pulse 0.6s ease-in-out 2;
}
@keyframes pulse {
  50% {
    transform: scale(1.15);
  }
}
.controls {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 8px;
}
.controls button {
  font: inherit;
  padding: 6px 14px;
  border: 1px solid #8a6a43;
  border-radius: 6px;
  background: #fdf3dc;
  color: inherit;
  cursor: pointer;
}
.controls button:disabled {
  opacity: 0.5;
  cursor: default;
}
.side-picker {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: 8px;
}
.side-picker button.active {
  background: #5b3a1a;
  color: #fdf3dc;
}
.info {
  margin: 0;
  font-size: 0.9rem;
  opacity: 0.8;
}
</style>
