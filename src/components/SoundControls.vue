<script setup lang="ts">
// Nút âm thanh kiểu gỗ cổ: [loa] bật/tắt hiệu ứng · [♪] bật/tắt nhạc nền · [thanh trượt] mở bảng âm lượng.
// Đọc/ghi thẳng audioSettings (tự lưu localStorage).
import { onBeforeUnmount, ref, useId, watch } from 'vue'
import { audioSettings } from '../audio/settings'
import { sfxClick } from '../audio/sfx'

withDefaults(defineProps<{ align?: 'left' | 'right' }>(), { align: 'left' })

const open = ref(false)
const root = ref<HTMLElement | null>(null)
const panelId = useId()

function toggleSfx() {
  audioSettings.sfxOn = !audioSettings.sfxOn
  // Vừa bật lại thì "tách" một tiếng để người chơi biết đã có tiếng
  if (audioSettings.sfxOn) sfxClick()
}
function toggleMusic() {
  audioSettings.musicOn = !audioSettings.musicOn
}

// Bấm ra ngoài hoặc Esc thì đóng bảng âm lượng
function onDocPointer(e: PointerEvent) {
  if (root.value && !root.value.contains(e.target as Node)) open.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') open.value = false
}
watch(open, (o) => {
  if (o) {
    document.addEventListener('pointerdown', onDocPointer, true)
    document.addEventListener('keydown', onKey)
  } else {
    document.removeEventListener('pointerdown', onDocPointer, true)
    document.removeEventListener('keydown', onKey)
  }
})
onBeforeUnmount(() => (open.value = false))

const pct = (v: number) => Math.round(v * 100)
</script>

<template>
  <div ref="root" class="sound" :class="align">
    <div class="pill" role="group" aria-label="Âm thanh">
      <button
        type="button"
        class="sbtn"
        :class="{ off: !audioSettings.sfxOn }"
        :aria-pressed="audioSettings.sfxOn"
        :title="audioSettings.sfxOn ? 'Tắt tiếng hiệu ứng' : 'Bật tiếng hiệu ứng'"
        :aria-label="'Hiệu ứng âm thanh: ' + (audioSettings.sfxOn ? 'bật' : 'tắt')"
        @click="toggleSfx"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path class="fill" d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
          <template v-if="audioSettings.sfxOn">
            <path d="M15 9.2a4 4 0 0 1 0 5.6" />
            <path d="M17.6 6.8a7.4 7.4 0 0 1 0 10.4" />
          </template>
          <path v-else d="M15.5 9.5l5 5M20.5 9.5l-5 5" />
        </svg>
      </button>
      <button
        type="button"
        class="sbtn"
        :class="{ off: !audioSettings.musicOn }"
        :aria-pressed="audioSettings.musicOn"
        :title="audioSettings.musicOn ? 'Tắt nhạc nền' : 'Bật nhạc nền'"
        :aria-label="'Nhạc nền: ' + (audioSettings.musicOn ? 'bật' : 'tắt')"
        @click="toggleMusic"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 17.5V6l10-2v11.5" />
          <circle class="fill" cx="6.5" cy="17.5" r="2.5" />
          <circle class="fill" cx="16.5" cy="15.5" r="2.5" />
          <path v-if="!audioSettings.musicOn" d="M4 4l16 16" class="strike" />
        </svg>
      </button>
      <button
        type="button"
        class="sbtn"
        :aria-expanded="open"
        :aria-controls="panelId"
        title="Âm lượng"
        aria-label="Âm lượng"
        @click="open = !open"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 7h14M5 12h14M5 17h14" />
          <circle class="fill" cx="9" cy="7" r="2" />
          <circle class="fill" cx="15" cy="12" r="2" />
          <circle class="fill" cx="11" cy="17" r="2" />
        </svg>
      </button>
    </div>

    <Transition name="pop">
      <div v-if="open" :id="panelId" class="panel" role="group" aria-label="Âm lượng">
        <label class="row">
          <input v-model="audioSettings.sfxOn" type="checkbox" class="switch" />
          <span class="label">Hiệu ứng</span>
          <input
            v-model.number="audioSettings.sfxVolume"
            type="range"
            min="0"
            max="1"
            step="0.05"
            :disabled="!audioSettings.sfxOn"
            :aria-valuetext="`${pct(audioSettings.sfxVolume)}%`"
            aria-label="Âm lượng hiệu ứng"
            @change="sfxClick()"
          />
        </label>
        <label class="row">
          <input v-model="audioSettings.musicOn" type="checkbox" class="switch" />
          <span class="label">Nhạc nền</span>
          <input
            v-model.number="audioSettings.musicVolume"
            type="range"
            min="0"
            max="1"
            step="0.05"
            :disabled="!audioSettings.musicOn"
            :aria-valuetext="`${pct(audioSettings.musicVolume)}%`"
            aria-label="Âm lượng nhạc nền"
          />
        </label>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.sound {
  position: relative;
  display: inline-flex;
}
/* Ba nút tròn gỗ nối thành một thanh, viền vàng */
.pill {
  display: inline-flex;
  gap: 2px;
  padding: 2px;
  border-radius: 999px;
  background:
    repeating-linear-gradient(92deg, rgba(0, 0, 0, 0.06) 0 2px, transparent 2px 8px),
    linear-gradient(180deg, #7a4f26, #4e2f13);
  box-shadow:
    inset 0 0 0 1.5px #e3bf62,
    0 2px 6px rgba(40, 20, 5, 0.3);
}
.sbtn {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: #fdf3dc;
  cursor: pointer;
}
.sbtn:hover {
  background: rgba(255, 230, 180, 0.15);
}
.sbtn:focus-visible {
  outline: 2px solid #f3cf6b;
  outline-offset: -2px;
}
.sbtn.off {
  color: rgba(253, 243, 220, 0.5);
}
.sbtn svg {
  width: 19px;
  height: 19px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.sbtn svg .fill {
  fill: currentColor;
  stroke: none;
}
.sbtn svg .strike {
  stroke: #e85a44;
  stroke-width: 2;
}
/* Bảng âm lượng: giấy dó viền vàng, mở lên phía trên */
.panel {
  position: absolute;
  bottom: calc(100% + 8px);
  z-index: 8;
  width: 230px;
  padding: 10px 12px;
  border-radius: 10px;
  background: linear-gradient(180deg, #fcf4e0, #f1e2c2);
  border: 1px solid #c9a46a;
  box-shadow:
    inset 0 0 0 3px #fcf4e0,
    inset 0 0 0 4px rgba(185, 135, 40, 0.45),
    0 10px 24px rgba(40, 20, 5, 0.3);
  color: #3b2412;
}
.left .panel {
  left: 0;
}
.right .panel {
  right: 0;
}
.row {
  display: grid;
  grid-template-columns: auto auto 1fr;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  font-size: 0.9rem;
  font-weight: 600;
}
.label {
  white-space: nowrap;
}
input[type='range'] {
  width: 100%;
  min-width: 0;
  accent-color: #b3241a;
}
input[type='range']:disabled {
  opacity: 0.4;
}
.switch {
  width: 18px;
  height: 18px;
  margin: 0;
  accent-color: #b3241a;
}
.pop-enter-active,
.pop-leave-active {
  transition:
    opacity 150ms ease,
    transform 150ms ease;
}
.pop-enter-from,
.pop-leave-to {
  opacity: 0;
  transform: translateY(6px);
}
@media (prefers-reduced-motion: reduce) {
  .pop-enter-active,
  .pop-leave-active {
    transition: none;
  }
}
</style>
