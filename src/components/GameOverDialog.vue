<script setup lang="ts">
// Hộp thông báo kết thúc ván, vẽ thành cuộn giấy ngang: 2 trục sơn đỏ đầu vàng, giấy dó viền đỏ.
// Hoạt cảnh: cuộn hiện ra (đang cuốn) rồi mở sang hai bên. Thua: mở xong thì ngả xám rồi bị xé.
import { computed, nextTick, ref, watch } from 'vue'

const props = defineProps<{
  open: boolean
  title: string
  detail: string
  tone: 'win' | 'lose' | 'neutral'
  /** Cấp vừa được mở khoá nhờ ván này (nếu có). */
  unlocked?: { level: number; label: string } | null
  /** Thắng cấp cao nhất khi đã mở hết các cấp. */
  champion?: boolean
  /** Còn đi lại được (hiện nút "Đi lại": đóng hộp, ván tiếp tục). */
  canUndo?: boolean
}>()
const emit = defineEmits<{ newGame: []; close: []; playLevel: [level: number]; undo: [] }>()

/** Con dấu đỏ trên đầu cuộn: Thắng / Bại / Hoà / Vô địch. */
const seal = computed(() => (props.champion ? '冠' : props.tone === 'win' ? '勝' : props.tone === 'lose' ? '敗' : '和'))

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
      <span class="roller left" aria-hidden="true"></span>
      <div class="sheet-wrap">
        <div class="sheet">
          <span class="corner tl" aria-hidden="true"></span>
          <span class="corner tr" aria-hidden="true"></span>
          <span class="corner bl" aria-hidden="true"></span>
          <span class="corner br" aria-hidden="true"></span>
          <span v-if="champion" class="sparkles" aria-hidden="true">
            <i v-for="n in 6" :key="n" :style="{ '--n': n }">✦</i>
          </span>

          <span class="seal" aria-hidden="true">{{ seal }}</span>
          <h2 id="game-over-title">{{ title }}</h2>
          <p class="detail">{{ detail }}</p>

          <div v-if="unlocked" class="banner unlock" role="status">
            <span class="banner-icon" aria-hidden="true">🔓</span>
            <span>Đã mở khoá cấp {{ unlocked.level }}: <b>{{ unlocked.label }}</b>!</span>
          </div>
          <div v-else-if="champion" class="banner champion" role="status">
            <span class="banner-icon" aria-hidden="true">🏆</span>
            <span><b>Vô địch!</b> Bạn đã thắng cấp cao nhất. Không còn cấp nào làm khó được bạn.</span>
          </div>

          <div class="actions">
            <button v-if="unlocked" type="button" class="primary" @click="emit('playLevel', unlocked.level)">
              Chơi cấp {{ unlocked.level }}
            </button>
            <button type="button" :class="{ primary: !unlocked }" @click="emit('newGame')">Ván mới</button>
            <button v-if="canUndo" type="button" @click="emit('undo')">↶ Đi lại</button>
            <button type="button" @click="emit('close')">Xem lại bàn cờ</button>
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
  z-index: 10;
  animation: backdrop-in 200ms ease-out;
}
@keyframes backdrop-in {
  from {
    opacity: 0;
  }
}

/* ---- Cuộn giấy ngang ---- */
.dialog {
  --roller-w: 22px;
  --ease-open: cubic-bezier(0.5, 0, 0.2, 1);
  position: relative;
  width: min(380px, 100%);
  /* Tính cả padding vào bề rộng, để trên màn 360 px hộp không tràn ra lề */
  box-sizing: border-box;
  /* giấy nằm giữa 2 trục, lọt dưới trục 4px mỗi bên */
  padding: 0 calc(var(--roller-w) - 4px);
  /* danh sách filter giữ cố định để chuyển sang xám mượt */
  filter: drop-shadow(0 14px 22px rgba(0, 0, 0, 0.35)) grayscale(0) brightness(1);
  animation: scroll-appear 320ms ease-out both;
}
@keyframes scroll-appear {
  from {
    opacity: 0;
    transform: translateY(-24px) scale(0.9);
  }
}

/* Trục: ống sơn đỏ bóng, 2 vòng vàng gần đầu, núm vàng trên/dưới */
.roller {
  position: absolute;
  top: -12px;
  bottom: -12px;
  z-index: 2;
  width: var(--roller-w);
  border-radius: 3px;
  background:
    linear-gradient(
      180deg,
      transparent 14px,
      #e9c45c 14px 17px,
      transparent 17px calc(100% - 17px),
      #e9c45c calc(100% - 17px) calc(100% - 14px),
      transparent calc(100% - 14px)
    ),
    linear-gradient(90deg, #5e0f0a, #b3241a 28%, #e85a44 44%, #b3241a 62%, #6e140d);
}
.roller::before,
.roller::after {
  content: '';
  position: absolute;
  left: -3px;
  right: -3px;
  height: 11px;
  border-radius: 3px;
  background: linear-gradient(90deg, #7a4d10, #c9962e 25%, #fff1b8 48%, #e9c45c 62%, #7a4d10);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
}
.roller::before {
  top: -6px;
}
.roller::after {
  bottom: -6px;
}
.roller.left {
  left: 0;
  animation: roller-open-left 650ms var(--ease-open) 300ms both;
}
.roller.right {
  right: 0;
  transform-origin: 50% 0;
  animation: roller-open-right 650ms var(--ease-open) 300ms both;
}
/* Lúc đầu 2 trục chụm sát nhau ở giữa (cuộn đang cuốn), rồi kéo ra hai bên */
@keyframes roller-open-left {
  from {
    left: calc(50% - var(--roller-w));
  }
  to {
    left: 0;
  }
}
@keyframes roller-open-right {
  from {
    right: calc(50% - var(--roller-w));
  }
  to {
    right: 0;
  }
}
.sheet-wrap {
  animation: sheet-open 650ms var(--ease-open) 300ms both;
}
@keyframes sheet-open {
  from {
    clip-path: inset(0 50% 0 50%);
  }
  to {
    clip-path: inset(0 0 0 0);
  }
}

/* Giấy: dó ngả vàng, băng đỏ chỉ vàng trên/dưới, khung chỉ vàng đôi, 4 góc hoa văn */
.sheet {
  position: relative;
  padding: 24px 22px 22px;
  text-align: center;
  color: #3b2412;
  background:
    linear-gradient(
      180deg,
      #a8231a 0 9px,
      #e9c45c 9px 11px,
      transparent 11px calc(100% - 11px),
      #e9c45c calc(100% - 11px) calc(100% - 9px),
      #a8231a calc(100% - 9px)
    ),
    radial-gradient(ellipse at 50% 42%, transparent 50%, rgba(140, 95, 40, 0.2)),
    linear-gradient(180deg, #fcf4e0, #f3e3c0);
}
.sheet::before {
  content: '';
  position: absolute;
  inset: 16px 8px;
  border: 3px double rgba(185, 135, 40, 0.65);
  pointer-events: none;
}
.corner {
  position: absolute;
  width: 14px;
  height: 14px;
  border: 2px solid #b3241a;
  pointer-events: none;
}
.corner::after {
  content: '';
  position: absolute;
  width: 5px;
  height: 5px;
  background: #c9962e;
}
.corner.tl {
  top: 22px;
  left: 14px;
  border-right: none;
  border-bottom: none;
}
.corner.tr {
  top: 22px;
  right: 14px;
  border-left: none;
  border-bottom: none;
}
.corner.bl {
  bottom: 22px;
  left: 14px;
  border-right: none;
  border-top: none;
}
.corner.br {
  bottom: 22px;
  right: 14px;
  border-left: none;
  border-top: none;
}
.corner.tl::after,
.corner.bl::after {
  left: 3px;
}
.corner.tr::after,
.corner.br::after {
  right: 3px;
}
.corner.tl::after,
.corner.tr::after {
  top: 3px;
}
.corner.bl::after,
.corner.br::after {
  bottom: 3px;
}

/* Con dấu son đóng xuống sau khi cuộn mở */
.seal {
  display: inline-grid;
  place-items: center;
  width: 46px;
  height: 46px;
  margin: 4px 0 6px;
  border-radius: 7px;
  background: #b3241a;
  color: #fff3d6;
  font: 700 28px/1 'KaiTi', 'STKaiti', 'Noto Serif SC', 'Songti SC', 'SimSun', serif;
  box-shadow:
    inset 0 0 0 2px #b3241a,
    inset 0 0 0 4px #fff3d6;
  transform: rotate(-6deg);
  animation: stamp 320ms cubic-bezier(0.3, 1.5, 0.5, 1) 900ms both;
}
@keyframes stamp {
  from {
    opacity: 0;
    transform: rotate(-6deg) scale(1.9);
  }
}
.neutral .seal {
  background: #7a5a2a;
  box-shadow:
    inset 0 0 0 2px #7a5a2a,
    inset 0 0 0 4px #fff3d6;
}
h2 {
  margin: 0 0 6px;
  font-size: 1.3rem;
  color: #5a1a0e;
}
.win h2 {
  color: #9b1c12;
}
.detail {
  margin: 0 0 12px;
}

/* Vô địch: giấy ánh vàng, băng vàng kim, dấu vàng, sao lấp lánh */
.champion .sheet {
  background:
    linear-gradient(
      180deg,
      #c9962e 0 9px,
      #fff1b8 9px 11px,
      transparent 11px calc(100% - 11px),
      #fff1b8 calc(100% - 11px) calc(100% - 9px),
      #c9962e calc(100% - 9px)
    ),
    radial-gradient(ellipse at 50% 30%, rgba(255, 255, 255, 0.7), transparent 60%),
    linear-gradient(180deg, #fff6d6, #f6df9a);
}
.champion .seal {
  background: linear-gradient(135deg, #f3d36e, #c9962e 55%, #fff1b8);
  color: #7a1a10;
  box-shadow:
    inset 0 0 0 2px #c9962e,
    inset 0 0 0 4px #fff6d6,
    0 0 14px rgba(255, 215, 100, 0.8);
}
.sparkles i {
  position: absolute;
  font-style: normal;
  color: #e0a823;
  text-shadow: 0 0 6px rgba(255, 220, 120, 0.9);
  pointer-events: none;
  animation: twinkle 1.6s ease-in-out calc(1000ms + var(--n) * 180ms) infinite both;
}
.sparkles i:nth-child(1) {
  top: 30px;
  left: 18%;
  font-size: 14px;
}
.sparkles i:nth-child(2) {
  top: 44px;
  right: 16%;
  font-size: 18px;
}
.sparkles i:nth-child(3) {
  top: 96px;
  left: 9%;
  font-size: 11px;
}
.sparkles i:nth-child(4) {
  top: 82px;
  right: 8%;
  font-size: 12px;
}
.sparkles i:nth-child(5) {
  top: 22px;
  left: 62%;
  font-size: 10px;
}
.sparkles i:nth-child(6) {
  top: 60px;
  left: 28%;
  font-size: 9px;
}
@keyframes twinkle {
  0%,
  100% {
    opacity: 0;
    transform: scale(0.4) rotate(0deg);
  }
  50% {
    opacity: 1;
    transform: scale(1) rotate(45deg);
  }
}

/* ---- Thua: mở xong thì ngả xám, rồi giấy bị xé một đường từ mép trên ---- */
.dialog.lose {
  animation:
    scroll-appear 320ms ease-out both,
    gray-out 700ms ease 1050ms forwards;
}
@keyframes gray-out {
  to {
    filter: drop-shadow(0 14px 22px rgba(0, 0, 0, 0.35)) grayscale(0.92) brightness(0.93);
  }
}
.lose .sheet {
  animation: tear 420ms cubic-bezier(0.2, 1.4, 0.4, 1) 1800ms both;
}
/* Cùng số điểm ở 2 trạng thái: lúc đầu 2 mép vết xé trùng nhau, sau đó tách ra */
@keyframes tear {
  from {
    clip-path: polygon(
      0 0, 74% 0, 75.5% 10%, 73.5% 19%, 76% 29%, 74% 38%, 75.5% 47%, 75% 56%,
      75.5% 47%, 74% 38%, 76% 29%, 73.5% 19%, 75.5% 10%, 74% 0, 100% 0, 100% 100%, 0 100%
    );
  }
  to {
    clip-path: polygon(
      0 0, 71.5% 0, 73.5% 10%, 71.5% 19%, 74.5% 29%, 73% 38%, 75% 47%, 75% 56%,
      76% 47%, 75% 38%, 77.5% 29%, 75.5% 19%, 78% 10%, 77% 0, 100% 0, 100% 100%, 0 100%
    );
  }
}
.lose .roller.right {
  animation:
    roller-open-right 650ms var(--ease-open) 300ms both,
    roller-droop 420ms cubic-bezier(0.2, 1.4, 0.4, 1) 1800ms forwards;
}
@keyframes roller-droop {
  to {
    transform: rotate(3deg) translate(3px, 3px);
  }
}
.lose .sheet-wrap {
  transform-origin: 75% 100%;
  animation:
    sheet-open 650ms var(--ease-open) 300ms both,
    tear-shake 300ms ease-out 1800ms;
}
@keyframes tear-shake {
  25% {
    transform: translateX(-2px) rotate(-0.4deg);
  }
  60% {
    transform: translateX(2px) rotate(0.3deg);
  }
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
  animation: glow 1.6s ease-in-out 1100ms 2;
}
.banner-icon {
  font-size: 1.4rem;
  line-height: 1;
}
.banner.champion .banner-icon {
  font-size: 1.8rem;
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
@keyframes glow {
  50% {
    box-shadow: 0 0 0 4px rgba(140, 192, 132, 0.35);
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

/* Màn hình rộng: hộp to hơn cho cân với sảnh */
@media (min-width: 960px) {
  .dialog {
    --roller-w: 26px;
    width: min(460px, 100%);
  }
  .sheet {
    padding: 28px 30px 26px;
  }
  h2 {
    font-size: 1.55rem;
  }
  .detail {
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

/* Giảm chuyển động: hiện ngay trạng thái cuối, không chạy hoạt cảnh */
@media (prefers-reduced-motion: reduce) {
  .backdrop,
  .dialog,
  .roller.left,
  .roller.right,
  .sheet-wrap,
  .sheet,
  .seal,
  .banner,
  .sparkles i {
    animation: none !important;
  }
  .dialog.lose {
    filter: drop-shadow(0 14px 22px rgba(0, 0, 0, 0.35)) grayscale(0.92) brightness(0.93);
  }
}
</style>
