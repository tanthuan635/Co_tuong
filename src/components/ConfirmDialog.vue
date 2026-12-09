<script setup lang="ts">
// Hộp xác nhận dạng cuộn giấy ngang nhỏ (cùng kiểu hộp kết thúc ván).
// Mở: cuộn hiện ra rồi kéo ra hai bên. Bấm nút: cuộn cuốn lại rồi mới báo kết quả.
import { nextTick, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{ open: boolean; title: string; message: string; confirmText: string; cancelText?: string; seal?: string }>(),
  { cancelText: 'Huỷ', seal: '問' },
)
const emit = defineEmits<{ confirm: []; cancel: [] }>()

const CLOSE_MS = 420
const closing = ref(false)
const cancelBtn = ref<HTMLButtonElement | null>(null)
watch(
  () => props.open,
  async (open) => {
    closing.value = false
    if (open) {
      await nextTick()
      cancelBtn.value?.focus()
    }
  },
)

function finish(kind: 'confirm' | 'cancel') {
  if (closing.value) return
  const done = () => (kind === 'confirm' ? emit('confirm') : emit('cancel'))
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return done()
  closing.value = true
  window.setTimeout(done, CLOSE_MS)
}
</script>

<template>
  <div v-if="open" class="backdrop" :class="{ closing }" @click.self="finish('cancel')" @keydown.esc="finish('cancel')">
    <div
      class="dialog"
      :class="{ closing }"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-msg"
    >
      <span class="roller left" aria-hidden="true"></span>
      <div class="sheet-wrap">
        <div class="sheet">
          <span class="seal" aria-hidden="true">{{ seal }}</span>
          <h2 id="confirm-title">{{ title }}</h2>
          <p id="confirm-msg">{{ message }}</p>
          <!-- Nội dung thêm (vd. hình minh hoạ) -->
          <slot />
          <div class="actions">
            <button ref="cancelBtn" type="button" @click="finish('cancel')">{{ cancelText }}</button>
            <button type="button" class="primary" @click="finish('confirm')">{{ confirmText }}</button>
          </div>
        </div>
      </div>
      <span class="roller right" aria-hidden="true"></span>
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
  background: rgba(40, 25, 10, 0.5);
  z-index: 20;
  animation: fade-in 200ms ease-out;
}
.backdrop.closing {
  animation: fade-out 200ms ease-in 220ms forwards;
}
@keyframes fade-in {
  from {
    opacity: 0;
  }
}
@keyframes fade-out {
  to {
    opacity: 0;
  }
}

.dialog {
  --roller-w: 18px;
  --ease: cubic-bezier(0.5, 0, 0.2, 1);
  position: relative;
  width: min(330px, 100%);
  /* Tính cả padding vào bề rộng, để trên màn 360 px hộp không tràn ra lề */
  box-sizing: border-box;
  padding: 0 calc(var(--roller-w) - 4px);
  filter: drop-shadow(0 12px 20px rgba(0, 0, 0, 0.35));
  animation: appear 260ms ease-out both;
}
@keyframes appear {
  from {
    opacity: 0;
    transform: translateY(-18px) scale(0.92);
  }
}
.roller {
  position: absolute;
  top: -10px;
  bottom: -10px;
  z-index: 2;
  width: var(--roller-w);
  border-radius: 3px;
  background:
    linear-gradient(
      180deg,
      transparent 12px,
      #e9c45c 12px 15px,
      transparent 15px calc(100% - 15px),
      #e9c45c calc(100% - 15px) calc(100% - 12px),
      transparent calc(100% - 12px)
    ),
    linear-gradient(90deg, #5e0f0a, #b3241a 28%, #e85a44 44%, #b3241a 62%, #6e140d);
}
.roller::before,
.roller::after {
  content: '';
  position: absolute;
  left: -3px;
  right: -3px;
  height: 9px;
  border-radius: 3px;
  background: linear-gradient(90deg, #7a4d10, #c9962e 25%, #fff1b8 48%, #e9c45c 62%, #7a4d10);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
}
.roller::before {
  top: -5px;
}
.roller::after {
  bottom: -5px;
}
.roller.left {
  left: 0;
  animation: open-left 520ms var(--ease) 200ms both;
}
.roller.right {
  right: 0;
  animation: open-right 520ms var(--ease) 200ms both;
}
@keyframes open-left {
  from {
    left: calc(50% - var(--roller-w));
  }
}
@keyframes open-right {
  from {
    right: calc(50% - var(--roller-w));
  }
}
.sheet-wrap {
  animation: open-sheet 520ms var(--ease) 200ms both;
}
@keyframes open-sheet {
  from {
    clip-path: inset(0 50% 0 50%);
  }
  to {
    clip-path: inset(0 0 0 0);
  }
}
/* Đóng: cuốn ngược vào giữa */
.dialog.closing .roller.left {
  animation: close-left 360ms var(--ease) forwards;
}
.dialog.closing .roller.right {
  animation: close-right 360ms var(--ease) forwards;
}
.dialog.closing .sheet-wrap {
  animation: close-sheet 360ms var(--ease) forwards;
}
.dialog.closing {
  animation: vanish 180ms ease-in 260ms forwards;
}
@keyframes close-left {
  from {
    left: 0;
  }
  to {
    left: calc(50% - var(--roller-w));
  }
}
@keyframes close-right {
  from {
    right: 0;
  }
  to {
    right: calc(50% - var(--roller-w));
  }
}
@keyframes close-sheet {
  from {
    clip-path: inset(0 0 0 0);
  }
  to {
    clip-path: inset(0 50% 0 50%);
  }
}
@keyframes vanish {
  to {
    opacity: 0;
    transform: scale(0.9);
  }
}

.sheet {
  position: relative;
  padding: 20px 18px 18px;
  text-align: center;
  color: #3b2412;
  background:
    linear-gradient(
      180deg,
      #a8231a 0 7px,
      #e9c45c 7px 9px,
      transparent 9px calc(100% - 9px),
      #e9c45c calc(100% - 9px) calc(100% - 7px),
      #a8231a calc(100% - 7px)
    ),
    radial-gradient(ellipse at 50% 42%, transparent 50%, rgba(140, 95, 40, 0.2)),
    linear-gradient(180deg, #fcf4e0, #f3e3c0);
}
.sheet::before {
  content: '';
  position: absolute;
  inset: 13px 7px;
  border: 3px double rgba(185, 135, 40, 0.6);
  pointer-events: none;
}
.seal {
  display: inline-grid;
  place-items: center;
  width: 38px;
  height: 38px;
  margin-bottom: 4px;
  border-radius: 6px;
  background: #b3241a;
  color: #fff3d6;
  font: 700 23px/1 'KaiTi', 'STKaiti', 'Noto Serif SC', 'Songti SC', 'SimSun', serif;
  box-shadow:
    inset 0 0 0 2px #b3241a,
    inset 0 0 0 3.5px #fff3d6;
  transform: rotate(-6deg);
  animation: stamp 280ms cubic-bezier(0.3, 1.5, 0.5, 1) 650ms both;
}
@keyframes stamp {
  from {
    opacity: 0;
    transform: rotate(-6deg) scale(1.8);
  }
}
h2 {
  margin: 0 0 4px;
  font-size: 1.12rem;
  color: #5a1a0e;
}
p {
  position: relative;
  margin: 0 0 12px;
  text-wrap: pretty;
}
.actions {
  position: relative;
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
  border: none;
  background: linear-gradient(180deg, #c8382b, #8e1b12);
  color: #fff3d6;
  font-weight: 700;
  box-shadow:
    inset 0 0 0 1.5px #e3bf62,
    0 2px 0 #5a0e0a;
}
@media (min-width: 960px) {
  .dialog {
    width: min(380px, 100%);
  }
  .sheet {
    padding: 22px 24px 20px;
  }
  h2 {
    font-size: 1.25rem;
  }
  button {
    min-height: 42px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .backdrop,
  .dialog,
  .roller.left,
  .roller.right,
  .sheet-wrap,
  .seal {
    animation: none !important;
  }
}
</style>
