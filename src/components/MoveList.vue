<script setup lang="ts">
// Lịch sử nước đi theo cặp (Đỏ - Đen), tự cuộn tới nước mới nhất.
import { computed, nextTick, ref, watch } from 'vue'
import type { Color } from '../core/types'

const props = defineProps<{
  /** Ký hiệu từng nửa nước, theo thứ tự. */
  notations: string[]
  /** Bên đi nước đầu tiên (ván load từ FEN có thể bắt đầu bằng Đen). */
  firstTurn: Color
  /** Số thứ tự nước đầu tiên. */
  firstNumber?: number
}>()

interface Row {
  number: number
  red: string | null
  black: string | null
  /** Chỉ số nửa nước của ô Đỏ/Đen, để đánh dấu nước mới nhất. */
  redIdx: number
  blackIdx: number
}

const rows = computed<Row[]>(() => {
  const out: Row[] = []
  let number = props.firstNumber ?? 1
  let i = 0
  const list = props.notations
  if (props.firstTurn === 'black' && list.length) {
    out.push({ number, red: null, black: list[0]!, redIdx: -1, blackIdx: 0 })
    number++
    i = 1
  }
  for (; i < list.length; i += 2) {
    out.push({ number, red: list[i]!, black: list[i + 1] ?? null, redIdx: i, blackIdx: i + 1 })
    number++
  }
  return out
})

const lastIdx = computed(() => props.notations.length - 1)
const scroller = ref<HTMLElement | null>(null)

watch(
  () => props.notations.length,
  async () => {
    await nextTick()
    const el = scroller.value
    if (el) el.scrollTop = el.scrollHeight
  },
)
</script>

<template>
  <!-- Cuộn giấy treo: trục gỗ trên/dưới, giấy dó ở giữa, cùng kiểu với 2 bảng ở sảnh -->
  <section class="move-list" aria-label="Lịch sử nước đi">
    <span class="rod" aria-hidden="true"></span>
    <div class="paper">
      <h2>Nước đi</h2>
      <div ref="scroller" class="scroller">
        <p v-if="!notations.length" class="empty">Chưa có nước nào.</p>
        <table v-else>
          <tbody>
            <tr v-for="r in rows" :key="r.number">
              <th scope="row">{{ r.number }}.</th>
              <td class="red-move" :class="{ latest: r.redIdx === lastIdx }">{{ r.red ?? '…' }}</td>
              <td class="black-move" :class="{ latest: r.blackIdx === lastIdx }">{{ r.black ?? '' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    <span class="rod small" aria-hidden="true"></span>
  </section>
</template>

<style scoped>
.move-list {
  --rod-h: 16px;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
/* Trục gỗ tròn, 2 đầu núm sơn đỏ viền vàng */
.rod {
  position: relative;
  z-index: 1;
  flex: none;
  height: var(--rod-h);
  margin: 0 calc(var(--rod-h) * 1.05);
  border-radius: 2px;
  background:
    linear-gradient(180deg, rgba(255, 240, 200, 0.55), transparent 35%, rgba(0, 0, 0, 0.35) 85%),
    repeating-linear-gradient(90deg, rgba(90, 55, 20, 0.12) 0 2px, transparent 2px 9px),
    linear-gradient(90deg, #a87a43, #d4ab6c 30%, #c49758 70%, #9a6c38);
  box-shadow: 0 3px 5px rgba(0, 0, 0, 0.35);
}
.rod::before,
.rod::after {
  content: '';
  position: absolute;
  top: -22%;
  bottom: -22%;
  width: calc(var(--rod-h) * 1.1);
  border-radius: 2px 40% 40% 2px / 2px 50% 50% 2px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.5), transparent 38%, rgba(0, 0, 0, 0.45)),
    linear-gradient(90deg, #f3d36e 0 14%, #9a6a1c 14% 18%, #b3241a 18% 58%, #f3d36e 58% 66%, #8e1b12 66%);
}
.rod::before {
  left: calc(var(--rod-h) * -1.08);
  transform: scaleX(-1);
}
.rod::after {
  right: calc(var(--rod-h) * -1.08);
}
.rod.small {
  height: calc(var(--rod-h) * 0.7);
  margin: calc(var(--rod-h) * -0.35) calc(var(--rod-h) * 0.7) 0;
}
.rod.small::before,
.rod.small::after {
  width: calc(var(--rod-h) * 0.8);
}
.rod.small::before {
  left: calc(var(--rod-h) * -0.78);
}
.rod.small::after {
  right: calc(var(--rod-h) * -0.78);
}
/* Giấy dó: mép trái/phải lởm chởm, lọt dưới trục */
.paper {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  margin: calc(var(--rod-h) * -0.5) calc(var(--rod-h) * 1.3) 0;
  padding-top: calc(var(--rod-h) * 0.5);
  background:
    radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(140, 95, 40, 0.2)),
    linear-gradient(180deg, #f6ead0, #f1e2c2 50%, #ecd9b4);
  -webkit-mask:
    linear-gradient(#000 0 0) center / calc(100% - 8px) 100% no-repeat,
    radial-gradient(circle at 100% 50%, #000 3.4px, transparent 3.8px) left / 4px 9px repeat-y,
    radial-gradient(circle at 0 50%, #000 3.4px, transparent 3.8px) right / 4px 7px repeat-y;
  mask:
    linear-gradient(#000 0 0) center / calc(100% - 8px) 100% no-repeat,
    radial-gradient(circle at 100% 50%, #000 3.4px, transparent 3.8px) left / 4px 9px repeat-y,
    radial-gradient(circle at 0 50%, #000 3.4px, transparent 3.8px) right / 4px 7px repeat-y;
}
h2 {
  margin: 0 12px;
  padding: 6px 0 4px;
  font-family: 'Pattaya', 'KaiTi', serif;
  font-weight: 400;
  font-size: 1.3rem;
  text-align: center;
  color: #8e1b12;
  border-bottom: 1px dashed #c9a46a;
}
.scroller {
  flex: 1;
  /* min-height: 0 để flex item co lại được, nếu không overflow-y: auto không bao giờ cuộn */
  min-height: 0;
  overflow-y: auto;
  padding: 4px 6px 8px;
  scroll-behavior: smooth;
  scrollbar-width: thin;
  scrollbar-color: #c9a46a transparent;
}
@media (prefers-reduced-motion: reduce) {
  .scroller {
    scroll-behavior: auto;
  }
}
.empty {
  margin: 10px 8px;
  opacity: 0.6;
  font-size: 0.9rem;
  text-align: center;
  font-style: italic;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.88rem;
}
tr:nth-child(even) {
  background: rgba(140, 95, 40, 0.06);
}
th {
  width: 2.3em;
  padding: 3px 4px 3px 6px;
  text-align: right;
  font-weight: 400;
  opacity: 0.55;
}
td {
  padding: 3px 6px;
  white-space: nowrap;
}
.red-move {
  color: #a31515;
}
.black-move {
  color: #1f1a14;
}
/* Nước mới nhất: nền vàng nhạt, chữ hiện ra như mực thấm */
td.latest {
  background: rgba(227, 191, 98, 0.35);
  border-radius: 4px;
  font-weight: 700;
  animation: ink 420ms ease-out;
}
@keyframes ink {
  from {
    opacity: 0;
    filter: blur(2px);
    transform: translateX(-4px);
  }
}
@media (prefers-reduced-motion: reduce) {
  td.latest {
    animation: none;
  }
}
</style>
