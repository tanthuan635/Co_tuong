<script setup lang="ts">
// Thông báo nhỏ "Có phiên bản mới, bấm để tải lại". Không tự reload: người chơi chủ động bấm.
import { applyUpdate, updateReady } from '../pwa/serviceWorker'
</script>

<template>
  <Transition name="toast">
    <div v-if="updateReady" class="toast" role="status">
      <button type="button" class="toast-btn" @click="applyUpdate">
        <span class="seal" aria-hidden="true">新</span>
        <span>Có phiên bản mới, bấm để tải lại</span>
      </button>
      <button type="button" class="close" aria-label="Để sau" @click="updateReady = false">×</button>
    </div>
  </Transition>
</template>

<style scoped>
.toast {
  position: fixed;
  left: 50%;
  bottom: max(14px, env(safe-area-inset-bottom));
  z-index: 30;
  transform: translateX(-50%);
  display: flex;
  align-items: stretch;
  max-width: calc(100vw - 24px);
  border-radius: 10px;
  background:
    repeating-linear-gradient(92deg, rgba(0, 0, 0, 0.06) 0 2px, transparent 2px 8px),
    linear-gradient(180deg, #7a4f26, #4e2f13);
  color: #fdf3dc;
  box-shadow:
    inset 0 0 0 1.5px #e3bf62,
    0 8px 20px rgba(40, 20, 5, 0.35);
}
.toast-btn,
.close {
  font: inherit;
  color: inherit;
  background: none;
  border: none;
  cursor: pointer;
}
.toast-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 6px 4px 6px 10px;
  font-weight: 700;
  text-align: left;
}
.seal {
  flex: none;
  display: inline-grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 5px;
  background: #b3241a;
  color: #fff3d6;
  font: 700 16px/1 'KaiTi', 'STKaiti', 'Noto Serif SC', 'Songti SC', 'SimSun', serif;
  box-shadow:
    inset 0 0 0 1.5px #b3241a,
    inset 0 0 0 2.5px #fff3d6;
}
.close {
  min-width: 40px;
  font-size: 1.3rem;
  opacity: 0.8;
  border-left: 1px solid rgba(227, 191, 98, 0.4);
}
.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 220ms ease,
    transform 220ms ease;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, 12px);
}
@media (prefers-reduced-motion: reduce) {
  .toast-enter-active,
  .toast-leave-active {
    transition: none;
  }
}
</style>
