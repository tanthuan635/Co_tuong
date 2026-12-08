<script setup lang="ts">
// Hộp xác nhận đơn giản (thay cho window.confirm, dễ bấm trên điện thoại).
import { nextTick, ref, watch } from 'vue'

const props = defineProps<{ open: boolean; title: string; message: string; confirmText: string }>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()

const cancelBtn = ref<HTMLButtonElement | null>(null)
watch(
  () => props.open,
  async (open) => {
    if (open) {
      await nextTick()
      cancelBtn.value?.focus()
    }
  },
)
</script>

<template>
  <div v-if="open" class="backdrop" @click.self="emit('cancel')" @keydown.esc="emit('cancel')">
    <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-msg">
      <h2 id="confirm-title">{{ title }}</h2>
      <p id="confirm-msg">{{ message }}</p>
      <div class="actions">
        <button ref="cancelBtn" type="button" @click="emit('cancel')">Huỷ</button>
        <button type="button" class="primary" @click="emit('confirm')">{{ confirmText }}</button>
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
  z-index: 20;
}
.dialog {
  width: min(300px, 100%);
  /* Tính cả padding vào bề rộng, để trên màn 360 px hộp không tràn ra lề */
  box-sizing: border-box;
  padding: 14px 16px;
  border-radius: 12px;
  background: #fdf6e6;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.25);
  text-align: center;
}
h2 {
  margin: 0 0 6px;
  font-size: 1.05rem;
}
p {
  margin: 0 0 12px;
}
.actions {
  display: flex;
  justify-content: center;
  gap: 8px;
}
button {
  font: inherit;
  min-height: 38px;
  min-width: 84px;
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
