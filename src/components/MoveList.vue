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
  <section class="move-list" aria-label="Lịch sử nước đi">
    <h2>Nước đi</h2>
    <div ref="scroller" class="scroller">
      <p v-if="!notations.length" class="empty">Chưa có nước nào.</p>
      <table v-else>
        <tbody>
          <tr v-for="r in rows" :key="r.number">
            <th scope="row">{{ r.number }}.</th>
            <td :class="{ latest: r.redIdx === lastIdx }">{{ r.red ?? '…' }}</td>
            <td :class="{ latest: r.blackIdx === lastIdx }">{{ r.black ?? '' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.move-list {
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: #fdf6e6;
  border: 1px solid #d9c29a;
  border-radius: 8px;
  overflow: hidden;
}
h2 {
  margin: 0;
  padding: 6px 10px;
  font-size: 0.9rem;
  border-bottom: 1px solid #e6d3ad;
}
.scroller {
  flex: 1;
  overflow-y: auto;
  padding: 4px 0;
  scroll-behavior: smooth;
}
@media (prefers-reduced-motion: reduce) {
  .scroller {
    scroll-behavior: auto;
  }
}
.empty {
  margin: 8px 12px;
  opacity: 0.6;
  font-size: 0.9rem;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.86rem;
}
th {
  width: 2.5em;
  padding: 2px 4px 2px 10px;
  text-align: right;
  font-weight: 400;
  opacity: 0.6;
}
td {
  padding: 2px 6px;
  white-space: nowrap;
}
td:nth-child(2) {
  color: #a31515;
}
td.latest {
  background: rgba(21, 101, 192, 0.14);
  border-radius: 4px;
  font-weight: 600;
}
</style>
