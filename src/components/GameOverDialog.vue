<script setup lang="ts">
// Hộp thông báo kết thúc ván.
import { nextTick, ref, watch } from 'vue'

const props = defineProps<{ open: boolean; title: string; detail: string; tone: 'win' | 'lose' | 'neutral' }>()
const emit = defineEmits<{ newGame: []; close: [] }>()

const primary = ref<HTMLButtonElement | null>(null)
watch(
  () => props.open,
  async (open) => {
    if (open) {
      await nextTick()
      primary.value?.focus()
    }
  },
)
</script>

<template>
  <div v-if="open" class="backdrop" @click.self="emit('close')" @keydown.esc="emit('close')">
    <div class="dialog" :class="tone" role="dialog" aria-modal="true" aria-labelledby="game-over-title">
      <h2 id="game-over-title">{{ title }}</h2>
      <p>{{ detail }}</p>
      <div class="actions">
        <button ref="primary" type="button" class="primary" @click="emit('newGame')">Ván mới</button>
        <button type="button" @click="emit('close')">Xem lại bàn cờ</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(40, 25, 10, 0.45);
  z-index: 10;
}
.dialog {
  width: min(320px, 100%);
  padding: 16px 18px;
  border-radius: 12px;
  background: #fdf6e6;
  border-top: 6px solid #8a6a43;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.25);
  text-align: center;
  animation: pop 160ms ease-out;
}
.dialog.win {
  border-top-color: #2e7d32;
}
.dialog.lose {
  border-top-color: #c62828;
}
@keyframes pop {
  from {
    transform: scale(0.94);
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .dialog {
    animation: none;
  }
}
h2 {
  margin: 0 0 6px;
  font-size: 1.2rem;
}
p {
  margin: 0 0 12px;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}
button {
  font: inherit;
  min-height: 38px;
  padding: 6px 14px;
  border: 1px solid #8a6a43;
  border-radius: 8px;
  background: #fff;
  color: inherit;
  cursor: pointer;
}
button.primary {
  background: #5b3a1a;
  border-color: #5b3a1a;
  color: #fdf3dc;
}
</style>
