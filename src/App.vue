<script setup lang="ts">
import { ref } from 'vue'
import BoardView from './components/BoardView.vue'
import { START_FEN, parseFen } from './core/fen'
import type { Position, Square } from './core/types'

// Bước 0: chỉ hiển thị bàn cờ và chọn quân. Chưa có luật (xem CLAUDE.md).
const position = ref<Position>(parseFen(START_FEN))
const selected = ref<Square | null>(null)

function onSquareClick(sq: Square) {
  const piece = position.value.board[sq.row]?.[sq.col]
  selected.value = piece ? sq : null
}
</script>

<template>
  <main class="app">
    <h1>Cờ Tướng</h1>
    <BoardView :board="position.board" :selected="selected" @square-click="onSquareClick" />
    <p class="turn">Lượt: {{ position.turn === 'red' ? 'Đỏ' : 'Đen' }}</p>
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
  padding: 24px;
}
.turn {
  font-weight: 600;
}
</style>
