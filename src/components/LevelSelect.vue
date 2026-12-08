<script setup lang="ts">
// Dropdown chọn cấp độ, tự vẽ cho hợp giao diện (danh sách của <select> gốc không tuỳ biến được).
// Bàn phím: Enter/Space/↓ mở, ↑/↓ di chuyển, Home/End, Enter chọn, Esc đóng.
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

export interface LevelOption {
  level: number
  label: string
  description: string
}

const props = defineProps<{ options: LevelOption[]; modelValue: number; labelledby?: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: number] }>()

const open = ref(false)
const activeIdx = ref(0)
const root = ref<HTMLElement | null>(null)
const listEl = ref<HTMLElement | null>(null)
const triggerEl = ref<HTMLButtonElement | null>(null)

const selected = computed(() => props.options.find((o) => o.level === props.modelValue) ?? props.options[0]!)
const selectedIdx = computed(() => Math.max(0, props.options.findIndex((o) => o.level === props.modelValue)))
const optionId = (i: number) => `level-option-${i}`

async function show() {
  open.value = true
  activeIdx.value = selectedIdx.value
  await nextTick()
  listEl.value?.focus()
}
function hide(refocus = true) {
  open.value = false
  if (refocus) triggerEl.value?.focus()
}
function choose(i: number) {
  const o = props.options[i]
  if (o) emit('update:modelValue', o.level)
  hide()
}

function onTriggerKey(e: KeyboardEvent) {
  if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
    e.preventDefault()
    void show()
  }
}
function onListKey(e: KeyboardEvent) {
  const last = props.options.length - 1
  switch (e.key) {
    case 'ArrowDown':
      activeIdx.value = Math.min(last, activeIdx.value + 1)
      break
    case 'ArrowUp':
      activeIdx.value = Math.max(0, activeIdx.value - 1)
      break
    case 'Home':
      activeIdx.value = 0
      break
    case 'End':
      activeIdx.value = last
      break
    case 'Enter':
    case ' ':
      choose(activeIdx.value)
      break
    case 'Escape':
      hide()
      break
    case 'Tab':
      hide(false)
      return
    default:
      return
  }
  e.preventDefault()
}

function onDocPointer(e: PointerEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) hide(false)
}
onMounted(() => document.addEventListener('pointerdown', onDocPointer))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocPointer))
</script>

<template>
  <div ref="root" class="level-select" :class="{ open }">
    <button
      ref="triggerEl"
      type="button"
      class="trigger"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-labelledby="labelledby"
      @click="open ? hide() : show()"
      @keydown="onTriggerKey"
    >
      <span class="badge">{{ selected.level }}</span>
      <span class="text">
        <span class="name">{{ selected.label }}</span>
        <span class="desc">{{ selected.description }}</span>
      </span>
      <span class="stars" aria-hidden="true">
        <i v-for="n in 5" :key="n" :class="{ on: n <= selected.level }"></i>
      </span>
      <span class="chevron" aria-hidden="true"></span>
    </button>

    <ul
      v-show="open"
      ref="listEl"
      class="list"
      role="listbox"
      tabindex="-1"
      :aria-labelledby="labelledby"
      :aria-activedescendant="optionId(activeIdx)"
      @keydown="onListKey"
    >
      <li
        v-for="(o, i) in options"
        :id="optionId(i)"
        :key="o.level"
        role="option"
        class="option"
        :aria-selected="o.level === modelValue"
        :class="{ active: i === activeIdx, selected: o.level === modelValue }"
        @pointerenter="activeIdx = i"
        @click="choose(i)"
      >
        <span class="badge">{{ o.level }}</span>
        <span class="text">
          <span class="name">{{ o.label }}</span>
          <span class="desc">{{ o.description }}</span>
        </span>
        <span class="stars" :aria-label="`Độ khó ${o.level}/5`">
          <i v-for="n in 5" :key="n" :class="{ on: n <= o.level }"></i>
        </span>
        <span class="check" aria-hidden="true">{{ o.level === modelValue ? '✓' : '' }}</span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.level-select {
  position: relative;
}
.trigger,
.option {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  text-align: left;
}
.trigger {
  min-height: 52px;
  padding: 6px 12px;
  font: inherit;
  color: inherit;
  background: #fff;
  border: 1.5px solid #c9ad7f;
  border-radius: 12px;
  cursor: pointer;
  transition:
    border-color 120ms,
    box-shadow 120ms;
}
.trigger:hover {
  border-color: #8a6a43;
}
.trigger:focus-visible,
.open .trigger {
  outline: none;
  border-color: #5b3a1a;
  box-shadow: 0 0 0 3px rgba(91, 58, 26, 0.15);
}
.badge {
  flex: none;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-weight: 800;
  color: #fdf3dc;
  background: radial-gradient(circle at 40% 35%, #8a5a2c, #5b3a1a);
  box-shadow: inset 0 0 0 2px rgba(253, 243, 220, 0.35);
}
.text {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  line-height: 1.25;
}
.name {
  font-weight: 700;
}
.desc {
  font-size: 0.82rem;
  opacity: 0.65;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.stars {
  display: flex;
  gap: 3px;
  flex: none;
}
.stars i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #e2cfa9;
}
.stars i.on {
  background: #c0392b;
}
.chevron {
  flex: none;
  width: 8px;
  height: 8px;
  margin: 0 4px 4px 4px;
  border-right: 2px solid #5b3a1a;
  border-bottom: 2px solid #5b3a1a;
  transform: rotate(45deg);
  transition: transform 150ms;
}
.open .chevron {
  transform: translateY(4px) rotate(-135deg);
}

.list {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(100% + 6px);
  z-index: 5;
  margin: 0;
  padding: 6px;
  list-style: none;
  background: #fffaf0;
  border: 1px solid #d9c29a;
  border-radius: 12px;
  box-shadow: 0 14px 30px rgba(58, 36, 16, 0.22);
  outline: none;
  animation: drop 140ms ease-out;
}
@keyframes drop {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
}
.option {
  min-height: 48px;
  padding: 6px 8px;
  border-radius: 9px;
  cursor: pointer;
}
.option + .option {
  margin-top: 2px;
}
.option .badge {
  color: #5b3a1a;
  background: #eedcb8;
  box-shadow: none;
}
.option.active {
  background: #f6e7c6;
}
.option.selected .badge {
  color: #fdf3dc;
  background: radial-gradient(circle at 40% 35%, #8a5a2c, #5b3a1a);
}
.option.selected .name {
  color: #5b3a1a;
}
.check {
  flex: none;
  width: 16px;
  font-weight: 800;
  color: #2e7d32;
  text-align: center;
}

@media (min-width: 960px) {
  .trigger {
    min-height: 60px;
  }
  .badge {
    width: 34px;
    height: 34px;
    font-size: 1.05rem;
  }
  .name {
    font-size: 1.1rem;
  }
  .desc {
    font-size: 0.9rem;
  }
  .option {
    min-height: 54px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .list {
    animation: none;
  }
  .chevron {
    transition: none;
  }
}
</style>
