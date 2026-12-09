<script setup lang="ts">
// Dải nước đi gọn cho điện thoại: một hàng ngang ký hiệu viết tắt ("1. P2-5 M8.7  2. X9-8 …"),
// vẽ như cuộn giấy ngang nhỏ có 2 trục hai đầu, tự cuộn tới nước mới nhất.
import { computed, nextTick, ref, watch } from 'vue'
import { abbreviateVietnamese } from '../core/notation'
import type { Color } from '../core/types'

const props = defineProps<{
  notations: string[]
  firstTurn: Color
  firstNumber?: number
}>()

interface Item {
  idx: number
  /** Số thứ tự nước, chỉ có ở nước của Đỏ (hoặc nước đầu tiên). */
  number: number | null
  color: Color
  short: string
  full: string
}

const items = computed<Item[]>(() => {
  let number = props.firstNumber ?? 1
  let color = props.firstTurn
  return props.notations.map((full, idx) => {
    const item: Item = {
      idx,
      number: color === 'red' || idx === 0 ? number : null,
      color,
      short: abbreviateVietnamese(full),
      full,
    }
    if (color === 'black') number++
    color = color === 'red' ? 'black' : 'red'
    return item
  })
})

const scroller = ref<HTMLElement | null>(null)
watch(
  () => props.notations.length,
  async () => {
    await nextTick()
    const el = scroller.value
    if (el) el.scrollLeft = el.scrollWidth
  },
)
</script>

<template>
  <section class="move-strip" aria-label="Lịch sử nước đi">
    <span class="roller" aria-hidden="true"></span>
    <div ref="scroller" class="track">
      <span v-if="!items.length" class="empty">Chưa có nước nào</span>
      <template v-for="it in items" :key="it.idx">
        <span v-if="it.number !== null" class="num">{{ it.number }}.</span>
        <span
          class="mv"
          :class="[it.color, { latest: it.idx === notations.length - 1 }]"
          :title="it.full"
          :aria-label="it.full"
          >{{ it.color === 'black' && it.number !== null ? '… ' : '' }}{{ it.short }}</span
        >
      </template>
    </div>
    <span class="roller" aria-hidden="true"></span>
  </section>
</template>

<style scoped>
.move-strip {
  --roller-w: 12px;
  display: flex;
  align-items: stretch;
  min-width: 0;
  height: 40px;
}
.roller {
  position: relative;
  z-index: 1;
  flex: none;
  width: var(--roller-w);
  margin: 4px 0;
  border-radius: 3px;
  background: linear-gradient(90deg, #5e0f0a, #b3241a 28%, #e85a44 44%, #b3241a 62%, #6e140d);
}
.roller::before,
.roller::after {
  content: '';
  position: absolute;
  left: -2px;
  right: -2px;
  height: 6px;
  border-radius: 2px;
  background: linear-gradient(90deg, #7a4d10, #c9962e 25%, #fff1b8 48%, #e9c45c 62%, #7a4d10);
}
.roller::before {
  top: -4px;
}
.roller::after {
  bottom: -4px;
}
.track {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 0 -3px;
  padding: 0 12px;
  overflow-x: auto;
  white-space: nowrap;
  scroll-behavior: smooth;
  scrollbar-width: none;
  background:
    linear-gradient(180deg, #a8231a 0 3px, #e9c45c 3px 4px, transparent 4px calc(100% - 4px), #e9c45c calc(100% - 4px) calc(100% - 3px), #a8231a calc(100% - 3px)),
    linear-gradient(180deg, #fcf4e0, #f1e2c2);
  font-size: 0.9rem;
}
.track::-webkit-scrollbar {
  display: none;
}
@media (prefers-reduced-motion: reduce) {
  .track {
    scroll-behavior: auto;
  }
}
.empty {
  margin: 0 auto;
  opacity: 0.6;
  font-style: italic;
}
.num {
  margin-left: 6px;
  opacity: 0.5;
  font-size: 0.8rem;
}
.num:first-child {
  margin-left: 0;
}
.mv {
  padding: 2px 5px;
  border-radius: 4px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.mv.red {
  color: #a31515;
}
.mv.black {
  color: #1f1a14;
}
.mv.latest {
  background: rgba(227, 191, 98, 0.45);
  box-shadow: inset 0 0 0 1px rgba(168, 129, 47, 0.6);
  animation: ink 380ms ease-out;
}
@keyframes ink {
  from {
    opacity: 0;
    transform: translateY(3px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .mv.latest {
    animation: none;
  }
}
</style>
