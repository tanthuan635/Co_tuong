<script setup lang="ts">
// Hộp thông báo kết thúc ván.
import { nextTick, ref, watch } from 'vue'

const props = defineProps<{
  open: boolean
  title: string
  detail: string
  tone: 'win' | 'lose' | 'neutral'
  /** Cấp vừa được mở khoá nhờ ván này (nếu có). */
  unlocked?: { level: number; label: string } | null
  /** Thắng cấp cao nhất khi đã mở hết các cấp. */
  champion?: boolean
}>()
const emit = defineEmits<{ newGame: []; close: []; playLevel: [level: number] }>()

const dialogEl = ref<HTMLElement | null>(null)
watch(
  () => props.open,
  async (open) => {
    if (open) {
      await nextTick()
      dialogEl.value?.querySelector<HTMLButtonElement>('button.primary')?.focus()
    }
  },
)
</script>

<template>
  <div v-if="open" class="backdrop" @click.self="emit('close')" @keydown.esc="emit('close')">
    <div ref="dialogEl" class="dialog" :class="[tone, { champion }]" role="dialog" aria-modal="true" aria-labelledby="game-over-title">
      <h2 id="game-over-title">{{ title }}</h2>
      <p>{{ detail }}</p>

      <div v-if="unlocked" class="banner unlock" role="status">
        <span class="banner-icon" aria-hidden="true">🔓</span>
        <span>Đã mở khoá cấp {{ unlocked.level }}: <b>{{ unlocked.label }}</b>!</span>
      </div>
      <div v-else-if="champion" class="banner champion" role="status">
        <span class="banner-icon" aria-hidden="true">🏆</span>
        <span><b>Vô địch!</b> Bạn đã thắng cấp cao nhất. Không còn cấp nào làm khó được bạn.</span>
      </div>

      <div class="actions">
        <button
          v-if="unlocked"
          type="button"
          class="primary"
          @click="emit('playLevel', unlocked.level)"
        >
          Chơi cấp {{ unlocked.level }}
        </button>
        <button
          type="button"
          :class="{ primary: !unlocked }"
          @click="emit('newGame')"
        >
          Ván mới
        </button>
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
  /* Tính cả padding vào bề rộng, để trên màn 360 px hộp không tràn ra lề */
  box-sizing: border-box;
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
.dialog.champion {
  border-top-color: #d9a92c;
  background: linear-gradient(180deg, #fff8e1, #fdf6e6 45%);
}
.banner.champion .banner-icon {
  font-size: 1.8rem;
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
.banner {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 12px;
  padding: 8px 10px;
  border-radius: 10px;
  text-align: left;
  font-size: 0.95rem;
  text-wrap: pretty;
  animation: glow 1.6s ease-in-out 2;
}
.banner-icon {
  font-size: 1.4rem;
  line-height: 1;
}
.banner.unlock {
  background: #e7f3e4;
  border: 1px solid #8cc084;
  color: #1f4d24;
}
.banner.champion {
  background: linear-gradient(135deg, #fff4cf, #ffe39a);
  border: 1px solid #d9a92c;
  color: #5a3d00;
}
/* Màn hình rộng: hộp to hơn cho cân với sảnh */
@media (min-width: 960px) {
  .dialog {
    width: min(400px, 100%);
    padding: 20px 24px;
  }
  h2 {
    font-size: 1.45rem;
  }
  p {
    font-size: 1.05rem;
  }
  .banner {
    font-size: 1.02rem;
    padding: 10px 12px;
  }
  button {
    min-height: 42px;
    padding: 6px 16px;
  }
}
@keyframes glow {
  50% {
    box-shadow: 0 0 0 4px rgba(140, 192, 132, 0.35);
  }
}
@media (prefers-reduced-motion: reduce) {
  .banner {
    animation: none;
  }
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
