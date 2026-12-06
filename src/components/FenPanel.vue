<script setup lang="ts">
// Công cụ dev: xem FEN thế cờ hiện tại và load thế cờ bất kỳ.
import { ref, watch } from 'vue'

const props = defineProps<{ fen: string }>()
const emit = defineEmits<{ load: [fen: string] }>()
defineExpose({ setError })

const input = ref(props.fen)
const error = ref('')
const copied = ref(false)

watch(
  () => props.fen,
  (f) => {
    input.value = f
    error.value = ''
  },
)

function setError(msg: string) {
  error.value = msg
}

async function copy() {
  await navigator.clipboard?.writeText(props.fen)
  copied.value = true
  setTimeout(() => (copied.value = false), 1000)
}
</script>

<template>
  <details class="fen-panel">
    <summary>FEN (dev)</summary>
    <textarea v-model="input" rows="2" spellcheck="false" aria-label="FEN"></textarea>
    <div class="row">
      <button type="button" @click="emit('load', input.trim())">Load</button>
      <button type="button" @click="copy">{{ copied ? 'Đã copy' : 'Copy FEN hiện tại' }}</button>
      <span v-if="error" class="error">{{ error }}</span>
    </div>
  </details>
</template>

<style scoped>
.fen-panel {
  width: min(560px, 95vw);
  font-size: 0.85rem;
}
summary {
  cursor: pointer;
  opacity: 0.7;
}
textarea {
  width: 100%;
  box-sizing: border-box;
  margin-top: 6px;
  font-family: ui-monospace, monospace;
  font-size: 0.8rem;
}
.row {
  display: flex;
  gap: 6px;
  align-items: center;
  flex-wrap: wrap;
}
button {
  font: inherit;
  padding: 3px 10px;
  cursor: pointer;
}
.error {
  color: #b71c1c;
}
</style>
