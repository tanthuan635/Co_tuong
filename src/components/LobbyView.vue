<script setup lang="ts">
// Sảnh game: màn hình đầu tiên khi mở web. Chọn chế độ, cấp độ, màu quân rồi vào ván.
// Bố cục: hoành phi (biển hiệu) căn giữa ở trên, bên dưới là 2 thẻ bằng nhau: Luật cơ bản | Thiết lập ván.
import { computed, ref, watch } from 'vue'
import type { Color, ColorChoice } from '../core/types'
import { LEVELS } from '../engine/levels'
import ConfirmDialog from './ConfirmDialog.vue'
import IosInstallArt from './IosInstallArt.vue'
import TransferDialog from './TransferDialog.vue'
import { sfxClick } from '../audio/sfx'
import SoundControls from './SoundControls.vue'
import type { ProgressData } from '../progressCode'
import { installVisible, requestInstall, snoozeInstall } from '../pwa/install'


const props = defineProps<{
  opponent: number
  playerColor: Color
  /** Lựa chọn màu đã lưu ở sảnh (có thể là ngẫu nhiên). */
  colorChoice: ColorChoice
  /** Mô tả ván đang chơi dở (nếu có) để hiện nút "Tiếp tục". */
  savedGame: { title: string; detail: string } | null
  /** Cấp cao nhất đã mở khoá (cấp lớn hơn bị khoá). */
  maxUnlocked: number
}>()
const emit = defineEmits<{
  start: [opts: { opponent: number; color: ColorChoice }]
  continue: []
  importProgress: [data: ProgressData]
}>()

const mode = ref<'ai' | 'pvp'>(props.opponent === 0 ? 'pvp' : 'ai')
const level = ref(props.opponent === 0 ? 1 : Math.min(props.opponent, props.maxUnlocked))
// Tiến độ bị reset (chế độ dev) thì cấp đang chọn có thể bị khoá: lùi về cấp cao nhất đã mở
watch(
  () => props.maxUnlocked,
  (max) => {
    if (level.value > max) level.value = max
  },
)
const isLocked = (lv: number) => lv > props.maxUnlocked
const color = ref<ColorChoice>(props.colorChoice)
// Cài đặt đổi từ bên ngoài (vd. vừa nhập mã tiến độ): cập nhật lựa chọn trên sảnh
watch(
  () => props.opponent,
  (o) => {
    mode.value = o === 0 ? 'pvp' : 'ai'
    if (o > 0) level.value = Math.min(o, props.maxUnlocked)
  },
)
watch(
  () => props.colorChoice,
  (c) => (color.value = c),
)

// ---- Chuyển tiến độ sang máy khác (mã CT-XXXX-XXXX) ----
const transferOpen = ref(false)
/** Mã xuất theo đúng lựa chọn đang có trên sảnh (kể cả màu "ngẫu nhiên"). */
const exportOpponent = computed(() => (mode.value === 'pvp' ? 0 : level.value))
const exportColor = computed(() => color.value)

const DESCRIPTIONS: Record<number, string> = {
  1: 'Mới tập chơi, hay đi hớ quân',
  2: 'Biết bắt quân, chưa nhìn xa',
  3: 'Tính trước vài nước',
  4: 'Nghĩ 2 giây mỗi nước',
  5: 'Fairy-Stockfish, rất mạnh',
}

const levels = computed(() => LEVELS.map((l) => ({ ...l, description: DESCRIPTIONS[l.level] ?? '' })))
const currentLevel = computed(() => levels.value.find((l) => l.level === level.value) ?? levels.value[0]!)

const COLORS: { value: ColorChoice; label: string; hint: string }[] = [
  { value: 'red', label: 'Đỏ', hint: 'Đi trước' },
  { value: 'black', label: 'Đen', hint: 'Đi sau' },
  { value: 'random', label: 'Ngẫu nhiên', hint: 'Bốc thăm' },
]

const RULES: { glyph: string; name: string; text: string }[] = [
  { glyph: '帥', name: 'Tướng', text: 'Đi 1 ô ngang/dọc trong cung. Hai tướng không được đối mặt trống trơn.' },
  { glyph: '仕', name: 'Sĩ', text: 'Đi chéo 1 ô, chỉ trong cung.' },
  { glyph: '相', name: 'Tượng', text: 'Đi chéo 2 ô, không qua sông, bị cản ở mắt tượng.' },
  { glyph: '傌', name: 'Mã', text: 'Đi chữ L, bị cản chân bởi quân sát bên.' },
  { glyph: '俥', name: 'Xe', text: 'Đi thẳng bao xa cũng được.' },
  { glyph: '炮', name: 'Pháo', text: 'Đi như xe; muốn ăn phải nhảy qua đúng 1 quân.' },
  { glyph: '兵', name: 'Tốt', text: 'Chỉ tiến; qua sông rồi được đi ngang.' },
]

/** Quân trang trí trôi nhẹ trên nền, đặt ở hai mép để không chồng lên hoành phi (vị trí theo % màn hình). */
const DECOR: { glyph: string; color: Color; x: number; y: number; size: number; delay: number }[] = [
  { glyph: '車', color: 'black', x: 3, y: 34, size: 64, delay: 0 },
  { glyph: '兵', color: 'red', x: 5, y: 78, size: 52, delay: 2.2 },
  { glyph: '仕', color: 'red', x: 4, y: 6, size: 42, delay: 5 },
  { glyph: '炮', color: 'red', x: 92, y: 30, size: 56, delay: 1.5 },
  { glyph: '馬', color: 'black', x: 93, y: 72, size: 66, delay: 3 },
  { glyph: '象', color: 'black', x: 94, y: 6, size: 44, delay: 4 },
]

/** Hoạt cảnh rời sảnh: cuộn giấy cuốn lên, cửa khép lại, cả sảnh mờ dần (khoảng 0,95 giây). */
const LEAVE_MS = 950
const leaving = ref(false)
function leaveThen(action: () => void) {
  if (leaving.value) return
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (reduce) return action()
  leaving.value = true
  window.setTimeout(action, LEAVE_MS)
}

// ---- Nút "Thêm vào màn hình chính" (PWA) ----
const iosGuideOpen = ref(false)
async function onInstall() {
  const r = await requestInstall()
  if (r === 'ios-guide') iosGuideOpen.value = true
}
function installLater() {
  iosGuideOpen.value = false
  snoozeInstall()
}

/** Còn ván dở thì hỏi ngay tại sảnh; Huỷ là ở lại sảnh, không có gì thay đổi. */
const confirmOpen = ref(false)
/** Tiếng "tách" rất nhẹ khi bấm nút trên sảnh. */
function onLobbyClick(e: MouseEvent) {
  if ((e.target as HTMLElement | null)?.closest('button')) sfxClick()
}

function start() {
  if (props.savedGame) confirmOpen.value = true
  else startNow()
}
function startNow() {
  confirmOpen.value = false
  const opts = { opponent: mode.value === 'pvp' ? 0 : level.value, color: color.value }
  leaveThen(() => emit('start', opts))
}
function continueGame() {
  leaveThen(() => emit('continue'))
}
</script>

<template>
  <section class="lobby" :class="{ leaving }" @click.capture="onLobbyClick" :aria-busy="leaving" aria-labelledby="lobby-title">
    <div class="decor" aria-hidden="true">
      <span
        v-for="(d, i) in DECOR"
        :key="i"
        class="decor-piece"
        :class="d.color"
        :style="{
          left: `${d.x}%`,
          top: `${d.y}%`,
          width: `${d.size}px`,
          height: `${d.size}px`,
          fontSize: `${d.size * 0.52}px`,
          animationDelay: `-${d.delay}s`,
        }"
        >{{ d.glyph }}</span
      >
    </div>

    <!-- ---- Cổng gỗ mái ngói bao quanh sảnh: mái + xà ngang + hoành phi, 2 cột, khung cửa ---- -->
    <div class="gate">
    <div class="gate-top" aria-hidden="true">
      <svg class="roof" viewBox="0 0 1000 120" preserveAspectRatio="none">
        <defs>
          <linearGradient id="roof-tile" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#d9733a" />
            <stop offset="0.55" stop-color="#c25a26" />
            <stop offset="1" stop-color="#9c3f17" />
          </linearGradient>
          <pattern id="roof-ribs" width="16" height="120" patternUnits="userSpaceOnUse">
            <rect width="16" height="120" fill="url(#roof-tile)" />
            <path d="M8 0 V120" stroke="#7d2f10" stroke-width="2.4" opacity="0.45" />
            <path d="M0 0 V120" stroke="#f29a63" stroke-width="1.2" opacity="0.35" />
          </pattern>
          <linearGradient id="roof-wood" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#6b3317" />
            <stop offset="1" stop-color="#3f1d0c" />
          </linearGradient>
        </defs>
        <!-- Mặt mái lõm cong, hai góc vút cao (đầu đao) -->
        <path
          class="roof-slope"
          d="M170 38 L830 38 C860 60 900 80 940 84 C968 86 988 70 998 30 C999 70 990 96 960 102 L40 102 C10 96 1 70 2 30 C12 70 32 86 60 84 C100 80 140 60 170 38 Z"
          fill="url(#roof-ribs)"
        />
        <!-- Hàng ngói diềm sáng màu chạy theo mép mái -->
        <path d="M40 100 L960 100" stroke="#f0a36b" stroke-width="3" opacity="0.6" />
        <path d="M60 84 C100 80 140 60 170 40 M940 84 C900 80 860 60 830 40" fill="none" stroke="#f0a36b" stroke-width="2.4" opacity="0.5" />
        <!-- Diềm mái gỗ cong theo mép, hai đầu vút lên -->
        <path
          d="M2 30 C1 70 10 96 40 102 L960 102 C990 96 999 70 998 30 L998 52 C996 96 988 116 956 116 L44 116 C12 116 4 96 2 52 Z"
          fill="url(#roof-wood)"
        />
        <!-- Nóc mái, hai đầu cong vút -->
        <path
          class="ridge"
          d="M170 28 L830 28 Q862 28 874 6 Q884 32 858 42 L142 42 Q116 32 126 6 Q138 28 170 28 Z"
          fill="#8f3a15"
          stroke="#5c220a"
          stroke-width="2"
        />
        <path d="M170 32 L830 32" stroke="#c4632c" stroke-width="2" opacity="0.6" />
        <!-- Trang trí vàng: đầu kìm 2 đầu nóc, đầu đao 2 góc mái, hạt châu giữa nóc -->
        <g class="roof-gold">
          <path d="M120 14 C98 8 100 -12 120 -6 C110 -2 112 6 124 6 C124 12 122 15 120 14 Z" transform="translate(126 6) scale(1.7) translate(-121 -14)" />
          <path d="M120 14 C98 8 100 -12 120 -6 C110 -2 112 6 124 6 C124 12 122 15 120 14 Z" transform="translate(874 6) scale(-1.7 1.7) translate(-121 -14)" />
          <path d="M5 68 C-6 56 0 40 14 44 C6 48 6 56 14 58 C10 66 8 69 5 68 Z" transform="translate(2 30) scale(1.6) translate(-5 -68)" />
          <path d="M5 68 C-6 56 0 40 14 44 C6 48 6 56 14 58 C10 66 8 69 5 68 Z" transform="translate(998 30) scale(-1.6 1.6) translate(-5 -68)" />
          <path d="M478 24 C462 22 460 8 474 6 C468 10 470 16 480 16 Z" transform="translate(500 20) scale(1.4) translate(-500 -20)" />
          <path d="M478 24 C462 22 460 8 474 6 C468 10 470 16 480 16 Z" transform="translate(500 20) scale(-1.4 1.4) translate(-500 -20)" />
          <circle cx="500" cy="14" r="12" />
        </g>
        <circle cx="500" cy="14" r="5.5" fill="none" stroke="#a8812f" stroke-width="1.6" />
      </svg>
      <!-- Xà ngang gỗ dưới mái, hoành phi treo vào đây -->
      <div class="beam"></div>
    </div>


    <!-- ---- Hàng dưới: 2 cột trụ và khung cửa gỗ chứa 2 thẻ bằng nhau ---- -->
    <div class="gate-body">
    <div class="gleaf left" aria-hidden="true">
      <span class="gleaf-panel"><i class="gleaf-motif"></i></span>
      <span class="gleaf-slats"></span>
      <span class="gleaf-panel"><i class="gleaf-motif"></i></span>
    </div>
    <div class="pillar left" aria-hidden="true">
      <span class="pillar-tile"></span>
      <span class="pillar-tile"></span>
    </div>
    <div class="gate-center">
    <!-- ---- Đầu trang: hoành phi treo ---- -->
    <header class="masthead">
      <div class="plaque-wrap">
        <!-- Dây treo hai bên, chụm vào một cái đinh ở giữa -->
        <svg class="cords" viewBox="0 0 200 24" preserveAspectRatio="none" aria-hidden="true">
          <path d="M40 24 L100 4 L160 24" />
          <circle cx="100" cy="4" r="3.2" />
        </svg>

        <div class="plaque">
          <!-- Hoạ tiết hồi văn (回纹) chạm ở 4 góc -->
          <svg v-for="pos in ['tl', 'tr', 'bl', 'br']" :key="pos" class="corner" :class="pos" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2 22 V2 H22 M6 22 V6 H18 V14 H10 V10 H14" />
          </svg>

          <span class="hero-piece red" aria-hidden="true">帥</span>
          <h1 id="lobby-title" class="title">Cờ Tướng</h1>
          <span class="hero-piece black" aria-hidden="true">將</span>
        </div>

        <!-- Tua rua hai góc dưới -->
        <svg v-for="side in ['left', 'right']" :key="side" class="tassel" :class="side" viewBox="0 0 16 40" aria-hidden="true">
          <path class="tassel-cord" d="M8 0 V10" />
          <circle class="tassel-knot" cx="8" cy="12" r="3.5" />
          <path class="tassel-fringe" d="M4 15 L3 38 M6 15 L5.5 39 M8 15 L8 40 M10 15 L10.5 39 M12 15 L13 38" />
        </svg>
      </div>

    </header>
    <div class="door">
    <div class="panels">
      <!-- Mỗi thẻ là một cuộn giấy treo: trục gỗ trên, giấy dó, trục nhỏ + bùa đỏ dưới -->
      <div class="scroll scroll-rules">
        <span class="scroll-rod" aria-hidden="true"></span>
        <div class="scroll-body">
      <section class="panel rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Luật cơ bản</h2>
        <!-- Desktop: nút chuyển tiến độ ở góc thẻ luật (điện thoại thì nằm dưới nút Chơi ngay) -->
        <button type="button" class="tool-chip transfer-corner" @click="transferOpen = true">
          <svg class="install-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5" /></svg>
          Chuyển tiến độ
        </button>
        <ul class="rule-list">
          <li v-for="r in RULES" :key="r.name">
            <span class="rule-glyph" aria-hidden="true">{{ r.glyph }}</span>
            <span><b>{{ r.name }}</b> · {{ r.text }}</span>
          </li>
        </ul>
        <p class="rules-win">Chiếu bí hoặc làm đối phương hết nước đi là thắng. Chiếu mãi bị xử thua.</p>
      </section>
          <span class="scroll-tail" aria-hidden="true">
            <span class="scroll-rod small"></span>
            <svg class="scroll-charm" viewBox="0 0 40 18">
              <path class="charm-curl" d="M2 2 C8 3 12 6 15 10 M38 2 C32 3 28 6 25 10" />
              <path class="charm-knot" d="M20 1 L25 6 L20 11 L15 6 Z" />
              <circle class="charm-bead" cx="20" cy="14" r="3" />
            </svg>
          </span>
        </div>
      </div>

      <div class="scroll scroll-setup">
        <span class="scroll-rod" aria-hidden="true"></span>
        <div class="scroll-body">
      <section class="panel setup" aria-label="Thiết lập ván">
        <h2>Chế độ</h2>
        <div class="segmented" :class="{ right: mode === 'pvp' }" role="radiogroup" aria-label="Chế độ chơi">
          <span class="seg-thumb" aria-hidden="true"></span>
          <button
            type="button"
            role="radio"
            :aria-checked="mode === 'ai'"
            :class="{ active: mode === 'ai' }"
            @click="mode = 'ai'"
          >
            Chơi với máy
          </button>
          <button
            type="button"
            role="radio"
            :aria-checked="mode === 'pvp'"
            :class="{ active: mode === 'pvp' }"
            @click="mode = 'pvp'"
          >
            Hai người chơi
          </button>
        </div>

        <!-- Khối cấp độ luôn có mặt để thẻ không co giãn khi đổi chế độ; chế độ 2 người thì khoá hết -->
        <h2 id="level-label">Cấp độ</h2>
        <div
          class="level-tiles"
          :class="{ 'pvp-off': mode === 'pvp' }"
          role="radiogroup"
          aria-labelledby="level-label"
          :aria-disabled="mode === 'pvp'"
        >
          <button
            v-for="(l, i) in levels"
            :key="l.level"
            type="button"
            role="radio"
            class="tile"
            :style="{ '--i': i }"
            :aria-checked="mode === 'ai' && level === l.level"
            :aria-disabled="isLocked(l.level) || mode === 'pvp'"
            :disabled="isLocked(l.level) || mode === 'pvp'"
            :aria-describedby="level === l.level ? 'level-desc' : undefined"
            :aria-label="
              mode === 'pvp'
                ? `Cấp ${l.level} ${l.label}, không dùng ở chế độ 2 người`
                : isLocked(l.level)
                  ? `Cấp ${l.level} ${l.label}, đang khoá. Thắng cấp ${l.level - 1} để mở`
                  : undefined
            "
            :class="{ active: mode === 'ai' && level === l.level, locked: isLocked(l.level) }"
            @click="level = l.level"
          >
            <span v-if="isLocked(l.level) || mode === 'pvp'" class="tile-lock" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M7 10V8a5 5 0 0 1 10 0v2h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2 0h6V8a3 3 0 0 0-6 0z" />
              </svg>
            </span>
            <span class="tile-num">{{ l.level }}</span>
            <span class="tile-name">{{ l.label }}</span>
            <span v-if="isLocked(l.level)" class="tile-unlock-hint">Thắng cấp {{ l.level - 1 }} để mở</span>
            <span v-else class="tile-stars" aria-hidden="true">
              <i v-for="n in 5" :key="n" :class="{ on: n <= l.level }"></i>
            </span>
          </button>
        </div>
        <div class="level-desc-wrap">
          <Transition name="desc" mode="out-in">
            <p v-if="mode === 'ai'" id="level-desc" key="ai" class="level-desc-box" aria-live="polite">
              <b>Cấp {{ currentLevel.level }} · {{ currentLevel.label }}:</b> {{ currentLevel.description }}
            </p>
            <p v-else key="pvp" class="level-desc-box pvp" aria-live="polite">
              <b>Hai người chơi:</b> không cần chọn cấp độ, hai bạn lần lượt đi quân.
            </p>
          </Transition>
        </div>

        <h2>{{ mode === 'ai' ? 'Bạn cầm quân' : 'Bên ngồi phía dưới' }}</h2>
        <div class="colors" role="radiogroup" aria-label="Màu quân">
          <button
            v-for="c in COLORS"
            :key="c.value"
            type="button"
            role="radio"
            class="color"
            :aria-checked="color === c.value"
            :class="[c.value, { active: color === c.value }]"
            @click="color = c.value"
          >
            <span class="swatch" aria-hidden="true"></span>
            <span class="color-label">{{ c.label }}</span>
            <span class="color-hint">{{ c.hint }}</span>
          </button>
        </div>

        <!-- Hàng cuối: (Tiếp tục ván dở) + Chơi ngay -->
        <div class="actions" :class="{ 'with-continue': savedGame }">
          <button
            v-if="savedGame"
            type="button"
            class="continue"
            :title="`${savedGame.title} · ${savedGame.detail}`"
            @click="continueGame"
          >
            <span class="continue-icon" aria-hidden="true">↻</span>
            <span class="continue-text">
              <span class="continue-title">Tiếp tục ván dở</span>
              <span class="continue-detail">{{ savedGame.title }} · {{ savedGame.detail }}</span>
            </span>
          </button>
          <button type="button" class="start" @click="start">
            <svg class="play-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" /></svg>
            Chơi ngay
          </button>
        </div>

        <!-- Cài như app: Chrome/Edge/Android mở hộp cài của trình duyệt, iOS mở hướng dẫn -->
        <div class="tools-row">
          <!-- Điện thoại / tablet dọc: nút âm thanh (màn rộng thì nằm ở chân trang) -->
          <SoundControls class="sound-lobby" />
          <template v-if="installVisible">
          <button type="button" class="tool-chip" @click="onInstall">
            <svg class="install-icon" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
              <path d="M12 7.5v7M9 11.5l3 3 3-3M10.5 18.5h3" />
            </svg>
            Thêm vào màn hình chính
          </button>
          <button type="button" class="install-later" @click="installLater">Để sau</button>
          </template>
          <button type="button" class="tool-chip transfer-inline" @click="transferOpen = true">
            <svg class="install-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5" /></svg>
            Chuyển tiến độ
          </button>
        </div>
      </section>
          <span class="scroll-tail" aria-hidden="true">
            <span class="scroll-rod small"></span>
            <svg class="scroll-charm" viewBox="0 0 40 18">
              <path class="charm-curl" d="M2 2 C8 3 12 6 15 10 M38 2 C32 3 28 6 25 10" />
              <path class="charm-knot" d="M20 1 L25 6 L20 11 L15 6 Z" />
              <circle class="charm-bead" cx="20" cy="14" r="3" />
            </svg>
          </span>
        </div>
      </div>
    </div>
    </div>
    </div>
    <div class="pillar right" aria-hidden="true">
      <span class="pillar-tile"></span>
      <span class="pillar-tile"></span>
    </div>
    <div class="gleaf right" aria-hidden="true">
      <span class="gleaf-panel"><i class="gleaf-motif"></i></span>
      <span class="gleaf-slats"></span>
      <span class="gleaf-panel"><i class="gleaf-motif"></i></span>
    </div>
    </div>
    </div>
    <ConfirmDialog
      :open="confirmOpen"
      title="Bắt đầu ván mới?"
      :message="savedGame ? `Ván đang chơi dở (${savedGame.title}, ${savedGame.detail}) sẽ mất.` : ''"
      confirm-text="Ván mới"
      cancel-text="Ở lại"
      seal="新"
      @confirm="startNow"
      @cancel="confirmOpen = false"
    />
    <TransferDialog
      :open="transferOpen"
      :max-unlocked="maxUnlocked"
      :opponent="exportOpponent"
      :player-color="exportColor"
      @apply="emit('importProgress', $event)"
      @close="transferOpen = false"
    />
    <ConfirmDialog
      :open="iosGuideOpen"
      title="Thêm vào màn hình chính"
      message="Bấm nút Chia sẻ (biểu tượng ô vuông có mũi tên) → chọn “Thêm vào MH chính”. Trên iPad, nút Chia sẻ nằm ở thanh trên cùng."
      confirm-text="Đã hiểu"
      cancel-text="Để sau"
      seal="裝"
      @confirm="iosGuideOpen = false"
      @cancel="installLater"
    >
      <IosInstallArt />
    </ConfirmDialog>
  </section>
</template>

<style scoped>
/*
 * Kích thước trong 2 thẻ dùng đơn vị em theo cỡ chữ của thẻ (--fs), để cả khối co giãn cùng nhau.
 * Màn rộng: --fs phụ thuộc chiều cao màn hình => sảnh vừa khít 1 màn hình, không cuộn.
 */
.lobby {
  --fs: 14px;
  --gold: #e3bf62;
  --gold-dark: #a8812f;
  --lacquer: #7d1712;
  position: relative;
  isolation: isolate;
  width: 100%;
  max-width: 1340px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

/* ---- Nền trang trí ---- */
.decor {
  position: fixed;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  pointer-events: none;
  background:
    radial-gradient(ellipse at 50% 35%, rgba(255, 248, 230, 0.85), rgba(243, 234, 216, 0) 65%),
    repeating-linear-gradient(0deg, rgba(91, 58, 26, 0.07) 0 1px, transparent 1px 56px),
    repeating-linear-gradient(90deg, rgba(91, 58, 26, 0.07) 0 1px, transparent 1px 56px),
    linear-gradient(160deg, #f6ecd6, #ecdcbc);
}
.decor-piece {
  position: absolute;
  display: grid;
  place-items: center;
  border-radius: 50%;
  font-weight: 700;
  opacity: 0.12;
  background: radial-gradient(circle at 40% 35%, #fffaf0, #f0dcb4);
  border: 2px solid #6b4a26;
  font-family: 'KaiTi', 'STKaiti', 'Noto Serif SC', 'Songti SC', 'SimSun', serif;
  animation: float 9s ease-in-out infinite alternate;
}
.decor-piece.red {
  color: #b71c1c;
}
.decor-piece.black {
  color: #1a1a1a;
}
@keyframes float {
  from {
    transform: translateY(-8px) rotate(-6deg);
  }
  to {
    transform: translateY(10px) rotate(6deg);
  }
}

/* ---- Đầu trang: hoành phi ---- */
.masthead {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 6px;
  width: 100%;
}
.plaque-wrap {
  position: relative;
  padding-top: 18px;
  /* chừa chỗ cho tua rua thòng xuống dưới hoành phi */
  padding-bottom: 30px;
}
.cords {
  position: absolute;
  top: 0;
  left: 8%;
  width: 84%;
  height: 22px;
  overflow: visible;
}
.cords path {
  fill: none;
  stroke: #8a1d16;
  stroke-width: 2.2;
  vector-effect: non-scaling-stroke;
}
.cords circle {
  fill: var(--gold);
  stroke: var(--gold-dark);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}
.plaque {
  position: relative;
  display: flex;
  align-items: center;
  gap: clamp(10px, 2vw, 22px);
  padding: 10px clamp(22px, 4vw, 44px);
  border-radius: 8px;
  /* Gỗ sơn mài đỏ thẫm, có vân gỗ mờ */
  background:
    repeating-linear-gradient(92deg, rgba(0, 0, 0, 0.05) 0 2px, transparent 2px 9px),
    radial-gradient(ellipse at 50% 30%, #a3241b, var(--lacquer) 55%, #560d09);
  border: 3px solid var(--gold);
  /* Viền kép vàng đồng: viền ngoài + một đường mảnh bên trong; khung gỗ nâu bên ngoài cùng */
  box-shadow:
    inset 0 0 0 3px #5a0e0a,
    inset 0 0 0 4.5px var(--gold-dark),
    0 0 0 4px #6b3f17,
    0 0 0 5.5px var(--gold-dark),
    0 8px 18px rgba(60, 20, 10, 0.35);
}
.corner {
  position: absolute;
  width: 20px;
  height: 20px;
  fill: none;
  stroke: var(--gold);
  stroke-width: 2;
}
.corner.tl {
  top: 6px;
  left: 6px;
}
.corner.tr {
  top: 6px;
  right: 6px;
  transform: scaleX(-1);
}
.corner.bl {
  bottom: 6px;
  left: 6px;
  transform: scaleY(-1);
}
.corner.br {
  bottom: 6px;
  right: 6px;
  transform: scale(-1, -1);
}
.title {
  margin: 0;
  padding: 0.05em 0.15em 0.12em;
  font-family: 'Pattaya', 'KaiTi', 'STKaiti', serif;
  font-weight: 400;
  font-size: clamp(2.3rem, 10vw, 3rem);
  line-height: 1.15;
  letter-spacing: 0.02em;
  white-space: nowrap;
  /* Chữ vàng kim, khắc nổi */
  background: linear-gradient(180deg, #fff6c9 0%, #f3cf6b 45%, #c99232 75%, #f0cd70 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  filter: drop-shadow(0 2px 0 #3d0905) drop-shadow(0 4px 5px rgba(0, 0, 0, 0.35));
}
.hero-piece {
  flex: none;
  width: clamp(36px, 9vw, 46px);
  height: clamp(36px, 9vw, 46px);
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: clamp(19px, 4.8vw, 24px);
  font-weight: 700;
  background: radial-gradient(circle at 40% 35%, #fffaf0, #f6e7c6 70%, #e3cd9f);
  border: 2px solid var(--gold-dark);
  box-shadow:
    0 3px 6px rgba(0, 0, 0, 0.35),
    inset 0 0 0 3px #f6e7c6,
    inset 0 0 0 4px currentColor;
  font-family: 'KaiTi', 'STKaiti', 'Noto Serif SC', 'Songti SC', 'SimSun', serif;
  animation: bob 3.2s ease-in-out infinite;
}
.hero-piece.red {
  color: #b71c1c;
  --tilt: -8deg;
}
.hero-piece.black {
  color: #1a1a1a;
  --tilt: 8deg;
  animation-delay: -1.6s;
}
@keyframes bob {
  0%,
  100% {
    transform: translateY(0) rotate(var(--tilt));
  }
  50% {
    transform: translateY(-4px) rotate(var(--tilt));
  }
}
.tassel {
  position: absolute;
  /* treo từ mép dưới hoành phi, nằm trong phần đệm dưới của khối bọc */
  bottom: -4px;
  width: 14px;
  height: 36px;
}
.tassel.left {
  left: 10px;
}
.tassel.right {
  right: 10px;
}
.tassel-cord {
  stroke: var(--gold-dark);
  stroke-width: 1.6;
}
.tassel-knot {
  fill: var(--gold);
  stroke: var(--gold-dark);
}
.tassel-fringe {
  stroke: #9c1f17;
  stroke-width: 1.4;
  stroke-linecap: round;
}

/* ---- Cổng gỗ mái ngói ---- */
.gate {
  --pillar-w: clamp(26px, 2.8vw, 44px);
  /* bề rộng mỗi cánh cửa mở ra ngoài 2 cột */
  --gleaf-w: clamp(64px, 7.2vw, 120px);
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.gate-top {
  position: relative;
  /* mái che phần cổng giữa (2 cột + khung cửa), không che 2 cánh đang mở */
  width: calc(100% - 2 * var(--gleaf-w) - 2 * clamp(10px, 1.4vw, 22px));
  margin: 0 auto;
  /* chừa chỗ cho trang trí vàng vút lên trên nóc mái */
  padding-top: clamp(12px, 2.2vh, 24px);
}
.roof {
  display: block;
  /* trang trí vàng trên nóc vượt lên trên khung svg */
  overflow: visible;
  width: calc(100% + 2 * var(--pillar-w));
  margin-left: calc(-1 * var(--pillar-w));
  height: 80px;
  filter: drop-shadow(0 4px 4px rgba(60, 25, 8, 0.28));
}
.roof-gold {
  fill: #e3bf62;
  stroke: #a8812f;
  stroke-width: 1.6;
}
.beam {
  height: 12px;
  margin: -2px calc(var(--pillar-w) * 0.2) 0;
  border-radius: 2px;
  background: linear-gradient(180deg, #7a3d1b, #4f240f);
  box-shadow:
    inset 0 2px 0 rgba(255, 210, 150, 0.25),
    inset 0 -2px 0 rgba(0, 0, 0, 0.25);
}
/* Phần giữa 2 cột: mảng song gỗ có hoành phi ở trên, khung cửa chứa 2 thẻ ở dưới */
.gate-center {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.gate .masthead {
  background:
    repeating-linear-gradient(90deg, rgba(58, 26, 9, 0.55) 0 4px, transparent 4px 24px),
    repeating-linear-gradient(0deg, rgba(58, 26, 9, 0.55) 0 4px, transparent 4px 24px),
    linear-gradient(180deg, #9b5a2b, #84461f);
  box-shadow: inset 0 0 0 2px rgba(58, 26, 9, 0.4);
}
.gate-body {
  width: 100%;
  display: grid;
  grid-template-columns: var(--gleaf-w) var(--pillar-w) minmax(0, 1fr) var(--pillar-w) var(--gleaf-w);
  align-items: stretch;
  perspective: 1100px;
  /* mép ngoài cánh cửa (gần người xem) phình ra theo phối cảnh: chừa chỗ để không lố khỏi màn hình */
  padding: 0 clamp(10px, 1.4vw, 22px);
  box-sizing: border-box;
}
/* Cột trụ màu kem, có ô gạch đỏ trang trí trên và dưới, đầu cột và chân cột */
.pillar {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  padding: 18px 0;
  /* Cột gỗ sơn nâu đỏ, có vân dọc và ánh sáng ở giữa cho tròn khối */
  background:
    repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.08) 0 1px, transparent 1px 5px),
    linear-gradient(90deg, #4a2010, #7e3a19 30%, #a95a2c 50%, #7a3818 75%, #431c0d);
  border: 1px solid #3a180a;
  box-shadow: 0 6px 12px rgba(60, 25, 8, 0.3);
}
.pillar::before,
.pillar::after {
  content: '';
  position: absolute;
  left: -5px;
  right: -5px;
  height: 10px;
  /* đầu cột, chân cột bằng đồng */
  background: linear-gradient(180deg, #f0d27a, #b8892f);
  border: 1px solid #7c5a1c;
  border-radius: 2px;
}
.pillar::before {
  top: -2px;
}
.pillar::after {
  bottom: -2px;
}
/* Ô gỗ chạm trên cột: viền vàng đồng, giữa có bông hoa nhỏ */
.pillar-tile {
  width: 62%;
  aspect-ratio: 1;
  background:
    radial-gradient(circle, #f0cd70 0 16%, transparent 17%),
    radial-gradient(circle, transparent 0 34%, rgba(240, 205, 112, 0.7) 35% 41%, transparent 42%),
    #5e2810;
  border: 2px solid #d9b45a;
  box-shadow: inset 0 0 0 2px #3a180a;
}
/* Khung cửa đang mở: lòng cửa tối phía sau 2 thẻ, 2 cánh cửa mở nghiêng ra hai bên */
.door {
  position: relative;
  /* chừa đủ chỗ hai bên để thấy trọn 2 cánh cửa đang mở */
  padding: 10px;
  background:
    radial-gradient(ellipse at 50% 0%, rgba(255, 214, 150, 0.25), transparent 60%),
    linear-gradient(180deg, #4a2412, #2e150a);
  border-top: 3px solid #5c2c12;
  box-shadow: inset 0 8px 18px rgba(0, 0, 0, 0.45);
}
/* Cánh cửa gỗ sơn đỏ mở xoay ra phía người xem, đứng ngoài 2 cột:
   ô chạm trên/dưới, chấn song dọc ở giữa, ke góc bằng đồng */
.gleaf {
  position: relative;
  display: grid;
  grid-template-rows: 22% 1fr 22%;
  gap: 6%;
  padding: 9% 10%;
  margin-top: 4%;
  background: linear-gradient(180deg, #b0461f, #8f3216 60%, #7a2a12);
  border: 3px solid #5e1d0b;
  border-radius: 3px;
  box-shadow:
    inset 0 0 0 2px rgba(255, 190, 140, 0.25),
    0 10px 18px rgba(50, 18, 6, 0.35);
}
.gleaf.left {
  transform-origin: right center;
  transform: rotateY(32deg);
}
.gleaf.right {
  transform-origin: left center;
  transform: rotateY(-32deg);
}
/* ke góc đồng ở 4 góc + bản lề phía cột */
.gleaf::after {
  content: '';
  position: absolute;
  inset: 4px;
  pointer-events: none;
  background:
    linear-gradient(#e3bf62, #e3bf62) left top / 16px 3px no-repeat,
    linear-gradient(#e3bf62, #e3bf62) left top / 3px 16px no-repeat,
    linear-gradient(#e3bf62, #e3bf62) right top / 16px 3px no-repeat,
    linear-gradient(#e3bf62, #e3bf62) right top / 3px 16px no-repeat,
    linear-gradient(#e3bf62, #e3bf62) left bottom / 16px 3px no-repeat,
    linear-gradient(#e3bf62, #e3bf62) left bottom / 3px 16px no-repeat,
    linear-gradient(#e3bf62, #e3bf62) right bottom / 16px 3px no-repeat,
    linear-gradient(#e3bf62, #e3bf62) right bottom / 3px 16px no-repeat;
}
.gleaf::before {
  content: '';
  position: absolute;
  top: 50%;
  width: 9px;
  height: 22px;
  transform: translateY(-50%);
  border-radius: 3px;
  background: linear-gradient(90deg, #b8892f, #f3d98a, #b8892f);
}
.gleaf.left::before {
  right: -4px;
}
.gleaf.right::before {
  left: -4px;
}
.gleaf-panel {
  display: grid;
  place-items: center;
  border-radius: 2px;
  background: linear-gradient(180deg, #9a3a19, #842f14);
  box-shadow:
    inset 0 0 0 2px #5e1d0b,
    inset 0 0 0 4px rgba(227, 191, 98, 0.45);
}
/* hoa văn chạm nổi giữa ô */
.gleaf-motif {
  width: 62%;
  height: 46%;
  border-radius: 50%;
  border: 2px solid rgba(227, 191, 98, 0.85);
  box-shadow:
    inset 0 0 0 3px rgba(94, 29, 11, 0.6),
    inset 0 0 0 5px rgba(227, 191, 98, 0.4);
}
/* chấn song dọc, nhìn xuyên qua thấy lòng tối phía sau */
.gleaf-slats {
  border-radius: 2px;
  background:
    linear-gradient(180deg, transparent 47%, #a8431f 47% 53%, transparent 53%),
    repeating-linear-gradient(90deg, #a8431f 0 9px, #2a1309 9px 16px);
  box-shadow: inset 0 0 0 2px #5e1d0b;
}

/* ---- Hàng dưới: 2 thẻ cùng kiểu, rộng bằng nhau, cao bằng nhau ---- */
.panels {
  width: 100%;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: clamp(16px, 2.2vw, 32px);
  align-items: stretch;
}
/* ---- Cuộn giấy treo ---- */
.scroll {
  --rod-h: clamp(15px, 2.5vh, 24px);
  --tail-h: calc(var(--rod-h) * 0.7 + 12px);
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  /* bùa đỏ được phép thò xuống lề cửa */
  padding-bottom: calc(var(--rod-h) * 0.62);
}
.scroll-body {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  /* giấy nằm lọt dưới trục: kéo lên nửa trục */
  margin: calc(var(--rod-h) * -0.5) calc(var(--rod-h) * 1.25) 0;
  filter: drop-shadow(0 6px 10px rgba(0, 0, 0, 0.35));
}
/* Trục gỗ tròn, hai đầu núm sơn đỏ viền vàng */
.scroll-rod {
  position: relative;
  z-index: 2;
  display: block;
  height: var(--rod-h);
  /* chừa 2 đầu cho núm, cả trục nằm gọn trong ô lưới */
  margin: 0 calc(var(--rod-h) * 1.05);
  border-radius: 2px;
  background:
    linear-gradient(180deg, rgba(255, 240, 200, 0.55), transparent 35%, rgba(0, 0, 0, 0.35) 85%),
    repeating-linear-gradient(90deg, rgba(90, 55, 20, 0.12) 0 2px, transparent 2px 9px),
    linear-gradient(90deg, #a87a43, #d4ab6c 30%, #c49758 70%, #9a6c38);
  box-shadow: 0 3px 5px rgba(0, 0, 0, 0.4);
}
.scroll-rod::before,
.scroll-rod::after {
  content: '';
  position: absolute;
  top: -22%;
  bottom: -22%;
  width: calc(var(--rod-h) * 1.1);
  border-radius: 2px 40% 40% 2px / 2px 50% 50% 2px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.5), transparent 38%, rgba(0, 0, 0, 0.45)),
    linear-gradient(90deg, #f3d36e 0 14%, #9a6a1c 14% 18%, #b3241a 18% 58%, #f3d36e 58% 66%, #8e1b12 66%);
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.4);
}
.scroll-rod::before {
  left: calc(var(--rod-h) * -1.08);
  transform: scaleX(-1);
}
.scroll-rod::after {
  right: calc(var(--rod-h) * -1.08);
}
.scroll-rod.small {
  height: calc(var(--rod-h) * 0.62);
  margin: 0 calc(var(--rod-h) * -0.35);
}
.scroll-rod.small::before,
.scroll-rod.small::after {
  width: calc(var(--rod-h) * 0.75);
}
.scroll-rod.small::before {
  left: calc(var(--rod-h) * -0.73);
}
.scroll-rod.small::after {
  right: calc(var(--rod-h) * -0.73);
}
/* Trục dưới + bùa đỏ treo giữa: nằm ngay dưới mép giấy */
.scroll-tail {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(100% - var(--rod-h) * 0.35);
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.scroll-tail .scroll-rod {
  align-self: stretch;
}
.scroll-charm {
  width: calc(var(--rod-h) * 3.4);
  margin-top: -3px;
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.35));
  overflow: visible;
}
.charm-curl {
  fill: none;
  stroke: #c9962e;
  stroke-width: 2.2;
  stroke-linecap: round;
}
.charm-knot {
  fill: #b3241a;
  stroke: #e9c45c;
  stroke-width: 1.4;
}
.charm-bead {
  fill: #e9c45c;
  stroke: #8a5a14;
  stroke-width: 1;
}
.panel {
  font-size: var(--fs);
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.6em;
  padding: calc(1em + var(--rod-h) * 0.5) 1.35em 1.25em;
  /* giấy dó ngả vàng, mép tối dần như giấy cũ */
  background:
    radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(140, 95, 40, 0.22)),
    radial-gradient(circle at 20% 30%, rgba(160, 120, 60, 0.07) 0 8%, transparent 9%),
    radial-gradient(circle at 75% 70%, rgba(160, 120, 60, 0.06) 0 10%, transparent 11%),
    linear-gradient(180deg, #f6ead0, #f1e2c2 50%, #ecd9b4);
  /* mép trái/phải lởm chởm như giấy xé */
  -webkit-mask:
    linear-gradient(#000 0 0) center / calc(100% - 8px) 100% no-repeat,
    radial-gradient(circle at 100% 50%, #000 3.4px, transparent 3.8px) left / 4px 9px repeat-y,
    radial-gradient(circle at 0 50%, #000 3.4px, transparent 3.8px) right / 4px 7px repeat-y;
  mask:
    linear-gradient(#000 0 0) center / calc(100% - 8px) 100% no-repeat,
    radial-gradient(circle at 100% 50%, #000 3.4px, transparent 3.8px) left / 4px 9px repeat-y,
    radial-gradient(circle at 0 50%, #000 3.4px, transparent 3.8px) right / 4px 7px repeat-y;
  min-width: 0;
}
h2 {
  margin: 0.1em 0 0;
  font-size: 0.82em;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  opacity: 0.7;
}
button {
  font: inherit;
  color: inherit;
  cursor: pointer;
}

/* Thẻ luật: các dòng giãn đều theo chiều cao, dòng cách thắng nằm sát đáy */
.rule-list {
  flex: 1;
  margin: 0.2em 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.5em;
  font-size: 1em;
  line-height: 1.4;
}
.rule-list li {
  display: flex;
  align-items: flex-start;
  gap: 0.6em;
}
.rule-glyph {
  flex: none;
  width: 1.75em;
  height: 1.75em;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 0.95em;
  font-weight: 700;
  color: #b71c1c;
  background: #f6e7c6;
  border: 1px solid #b08a5a;
  font-family: 'KaiTi', 'STKaiti', 'Noto Serif SC', 'Songti SC', 'SimSun', serif;
}
.rules-win {
  margin: 0;
  padding-top: 0.6em;
  border-top: 1px dashed #d9c29a;
  font-size: 0.95em;
  font-weight: 600;
}

/* Thẻ thiết lập */
.segmented {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.3em;
  padding: 0.3em;
  background: #eedcb8;
  border-radius: 0.7em;
}
.segmented button {
  position: relative;
  z-index: 1;
  min-height: 2.7em;
  border: none;
  border-radius: 0.55em;
  background: transparent;
  font-weight: 600;
  transition: color 220ms ease;
}
.segmented button.active {
  color: #fdf3dc;
}
/* Thanh nền trượt qua lại dưới nút đang chọn */
.seg-thumb {
  position: absolute;
  top: 0.3em;
  bottom: 0.3em;
  left: 0.3em;
  width: calc((100% - 0.9em) / 2);
  border-radius: 0.55em;
  background: #5b3a1a;
  box-shadow: 0 2px 6px rgba(60, 35, 10, 0.3);
  transition: transform 320ms cubic-bezier(0.34, 1.3, 0.5, 1);
}
.segmented.right .seg-thumb {
  transform: translateX(calc(100% + 0.3em));
}
@media (prefers-reduced-motion: reduce) {
  .seg-thumb {
    transition: none;
  }
}
.level-tiles {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.45em;
}
.tile {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2em;
  min-height: 5.2em;
  padding: 0.5em 0.15em 0.45em;
  background: #fff;
  border: 1.5px solid #e2cfa9;
  border-radius: 0.7em;
  transition:
    border-color 120ms,
    transform 120ms,
    background-color 120ms;
}
.tile:hover {
  border-color: #b08a5a;
  transform: translateY(-1px);
}
.tile.active {
  border-color: #5b3a1a;
  background: #fbefd5;
  box-shadow: inset 0 0 0 1px #5b3a1a;
}
.tile.active::after {
  content: '';
  position: absolute;
  bottom: -0.55em;
  left: 50%;
  width: 0.7em;
  height: 0.7em;
  background: #fbefd5;
  border-right: 1.5px solid #5b3a1a;
  border-bottom: 1.5px solid #5b3a1a;
  transform: translateX(-50%) rotate(45deg);
}
.tile.locked {
  cursor: not-allowed;
  background: #f3ead8;
  border-style: dashed;
  border-color: #cdb894;
}
.tile.locked:hover {
  transform: none;
  border-color: #cdb894;
}
.tile.locked .tile-num,
.tile.locked .tile-name {
  opacity: 0.45;
}
.tile-lock {
  position: absolute;
  top: 0.3em;
  right: 0.3em;
  width: 1.05em;
  height: 1.05em;
}
.tile-lock svg {
  width: 100%;
  height: 100%;
  fill: #8a6a43;
}
.tile-num {
  width: 1.9em;
  height: 1.9em;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-weight: 800;
  color: #5b3a1a;
  background: #eedcb8;
}
.tile.active .tile-num {
  color: #fdf3dc;
  background: radial-gradient(circle at 40% 35%, #8a5a2c, #5b3a1a);
}
.tile-name {
  font-size: 0.85em;
  font-weight: 700;
  line-height: 1.15;
  text-align: center;
}
.tile-stars {
  display: flex;
  gap: 0.15em;
}
.tile-stars i {
  width: 0.38em;
  height: 0.38em;
  border-radius: 50%;
  background: #e2cfa9;
}
.tile-stars i.on {
  background: #c0392b;
}
.tile-unlock-hint {
  font-size: 0.66em;
  line-height: 1.15;
  text-align: center;
  color: #8a6a43;
  padding: 0 0.15em;
}
/* Chế độ 2 người: các ô cấp độ "đóng lại" lần lượt từng ô */
.level-tiles .tile {
  transition:
    border-color 120ms,
    transform 260ms ease calc(var(--i) * 45ms),
    opacity 260ms ease calc(var(--i) * 45ms),
    filter 260ms ease calc(var(--i) * 45ms),
    background-color 120ms;
}
.level-tiles.pvp-off .tile {
  opacity: 0.5;
  filter: grayscale(0.85);
  transform: scale(0.94) translateY(2px);
  cursor: not-allowed;
}
.level-tiles.pvp-off .tile::after {
  opacity: 0;
}
.tile-lock {
  animation: lock-in 220ms ease-out;
}
@keyframes lock-in {
  from {
    opacity: 0;
    transform: translateY(-4px) scale(0.6);
  }
}
.level-desc-wrap {
  /* giữ chỗ cố định cho ô mô tả, chữ đổi qua lại không làm thẻ nhảy */
  display: grid;
}
.desc-enter-active,
.desc-leave-active {
  transition:
    opacity 160ms ease,
    transform 160ms ease;
}
.desc-enter-from {
  opacity: 0;
  transform: translateY(4px);
}
.desc-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
.level-desc-box.pvp {
  border-style: dashed;
  background: #f6ecd6;
}
.level-desc-box {
  margin: 0.15em 0 0;
  padding: 0.55em 0.85em;
  font-size: 0.92em;
  background: #fbefd5;
  border: 1.5px solid #5b3a1a;
  border-radius: 0.7em;
}
.colors {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.45em;
}
.color {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.15em;
  min-height: 4.2em;
  padding: 0.45em 0.3em;
  background: #fff;
  border: 1.5px solid #e2cfa9;
  border-radius: 0.7em;
  transition:
    border-color 120ms,
    transform 120ms;
}
.color:hover {
  border-color: #b08a5a;
  transform: translateY(-1px);
}
.color.active {
  border-color: #5b3a1a;
  background: #fbefd5;
  box-shadow: inset 0 0 0 1px #5b3a1a;
}
.swatch {
  width: 1.3em;
  height: 1.3em;
  border-radius: 50%;
  border: 2px solid #fdf3dc;
  box-shadow: 0 0 0 1px #6b4a26;
}
.color.red .swatch {
  background: #c62828;
}
.color.black .swatch {
  background: #1a1a1a;
}
.color.random .swatch {
  background: linear-gradient(90deg, #c62828 50%, #1a1a1a 50%);
}
.color-label {
  font-weight: 600;
}
.color-hint {
  font-size: 0.8em;
  opacity: 0.65;
}

/* Hàng nút cuối thẻ: luôn nằm sát đáy */
.actions {
  margin-top: auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.6em;
}
.actions.with-continue {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
}
/* Nút chơi: nổi bật */
.start {
  position: relative;
  min-height: 3.4em;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.55em;
  border: none;
  border-radius: 0.85em;
  background: linear-gradient(180deg, #e0392f, #b71c1c);
  color: #fff;
  font-size: 1.12em;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  box-shadow:
    0 4px 0 #7f1212,
    0 8px 18px rgba(183, 28, 28, 0.35);
  overflow: hidden;
  transition:
    transform 100ms,
    box-shadow 100ms,
    filter 120ms;
}
.start::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(110deg, transparent 30%, rgba(255, 255, 255, 0.35) 50%, transparent 70%);
  transform: translateX(-100%);
  animation: shine 3.5s ease-in-out infinite;
}
@keyframes shine {
  0%,
  60% {
    transform: translateX(-100%);
  }
  100% {
    transform: translateX(100%);
  }
}
.start:hover {
  filter: brightness(1.06);
}
.start:active {
  transform: translateY(3px);
  box-shadow:
    0 1px 0 #7f1212,
    0 4px 10px rgba(183, 28, 28, 0.3);
}
.play-icon {
  width: 1.4em;
  height: 1.4em;
  fill: currentColor;
}
.continue {
  display: flex;
  align-items: center;
  gap: 0.7em;
  padding: 0.5em 0.85em;
  min-height: 3.2em;
  text-align: left;
  background: linear-gradient(180deg, #3b7344, #2e5d34);
  color: #fff;
  border: none;
  border-radius: 0.85em;
  box-shadow: 0 3px 0 #1d3d22;
}
.continue:hover {
  filter: brightness(1.07);
}
.continue-icon {
  flex: none;
  width: 2.1em;
  height: 2.1em;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 1.1em;
  background: rgba(255, 255, 255, 0.18);
}
.continue-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.continue-detail {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.continue-title {
  font-weight: 700;
}
.continue-detail {
  font-size: 0.85em;
  opacity: 0.85;
}

/* ---- Màn rộng (≥ 900px) đủ cao: vừa khít 1 màn hình, mọi kích thước co theo chiều cao ---- */
@media (min-width: 900px) and (min-height: 600px) {
  .lobby {
    flex: 1;
    min-height: 0;
    justify-content: center;
    gap: clamp(10px, 2.2vh, 24px);
    --fs: clamp(11.5px, min(1.72vh, 1.15vw), 16px);
  }
  .masthead {
    gap: clamp(3px, 0.8vh, 8px);
  }
  .plaque-wrap {
    padding-top: clamp(12px, 2.4vh, 22px);
  }
  .cords {
    height: clamp(14px, 2.6vh, 24px);
  }
  .plaque {
    padding: clamp(4px, 1vh, 12px) clamp(28px, 3.6vw, 56px);
  }
  .title {
    /* khoảng 1,3–1,5 lần cỡ tiêu đề cũ (2.8rem) */
    font-size: clamp(2.6rem, min(4.6vw, 8vh), 4.2rem);
  }
  .hero-piece {
    width: clamp(40px, 7.4vh, 72px);
    height: clamp(40px, 7.4vh, 72px);
    font-size: clamp(21px, 3.9vh, 38px);
  }
  .corner {
    width: clamp(16px, 2.8vh, 26px);
    height: clamp(16px, 2.8vh, 26px);
  }
  /* Cổng co theo chiều cao màn hình */
  .roof {
    height: clamp(50px, 10vh, 100px);
  }
  .beam {
    height: clamp(8px, 1.5vh, 13px);
  }
  .plaque-wrap {
    padding-bottom: clamp(12px, 2.2vh, 24px);
  }
  .door {
    padding-top: clamp(2px, 0.5vh, 6px);
    padding-bottom: clamp(6px, 1.2vh, 12px);
  }
  /* Cao theo nội dung thẻ cao hơn (thẻ còn lại giãn bằng), cả khối căn giữa màn hình */
  .panels {
    flex: none;
  }
}

/* ---- Màn hẹp (< 900px): 1 cột, cuộn bình thường; thẻ thiết lập lên trước thẻ luật ---- */
@media (max-width: 899px) {
  .lobby {
    /* tablet rộng hơn một chút để bù phần 2 cột */
    max-width: min(560px, 100%);
    gap: 12px;
  }
  .panels {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
  /* trục mảnh hơn để giấy đủ rộng trên điện thoại */
  .scroll {
    --rod-h: clamp(12px, 3.4vw, 16px);
  }
  .scroll-body {
    margin-left: calc(var(--rod-h) * 0.9);
    margin-right: calc(var(--rod-h) * 0.9);
  }
  .scroll-setup {
    order: 1;
  }
  .scroll-rules {
    order: 2;
  }
  .rule-list {
    justify-content: flex-start;
  }
  /* Điện thoại: hàng nút chơi dính đáy màn hình khi cuộn để luôn thấy */
  .actions {
    position: sticky;
    bottom: 10px;
    z-index: 1;
  }
  .decor-piece {
    opacity: 0.08;
  }
  /* Cổng gọn lại: giữ mái, hoành phi và 2 cột gỗ mảnh; bỏ 2 cánh cửa để thẻ đủ rộng */
  .gate {
    --pillar-w: clamp(12px, 3vw, 22px);
  }
  .gate-body {
    grid-template-columns: var(--pillar-w) minmax(0, 1fr) var(--pillar-w);
  }
  .gleaf {
    display: none;
  }
  .pillar {
    padding: 14px 0;
  }
  .pillar::before,
  .pillar::after {
    left: -3px;
    right: -3px;
    height: 7px;
  }
  .pillar-tile {
    width: 70%;
    border-width: 1px;
  }
  /* mái phủ đúng bề ngang cổng, không thò ra ngoài màn hình */
  .roof {
    width: 100%;
    margin-left: 0;
  }
  .gate {
    --gleaf-w: 0px;
  }
  .gate-body {
    padding: 0;
  }
  .gate-top {
    width: 100%;
  }
  .door {
    padding: 8px;
  }
  .roof {
    height: 52px;
  }
}
/* Điện thoại nhỏ: lề gọn hơn vì có thêm 2 cột; nút "Chơi ngay" luôn trên một dòng */
@media (max-width: 420px) {
  .door {
    padding: 5px;
  }
  .panel {
    padding: 0.85em 0.8em 0.9em;
  }
  .start {
    white-space: nowrap;
    letter-spacing: 0.02em;
    font-size: 1.02em;
    gap: 0.4em;
  }
  .level-tiles {
    gap: 0.35em;
  }
}
/* Điện thoại nhỏ: 2 nút chia đều, ẩn dòng chi tiết của nút Tiếp tục (vẫn có trong title) */
@media (max-width: 480px) {
  .actions.with-continue {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
  .continue-detail {
    display: none;
  }
}

/* Nút cài như app: nhỏ, kiểu thẻ gỗ ngà viền vàng; "Để sau" là chữ mờ */
.tool-chip.transfer-corner {
  display: none;
}
.tools-row {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0.4em 0.9em;
  margin-top: -0.1em;
  font-size: 0.88em;
}
.tool-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.4em;
  min-height: 2.5em;
  padding: 0.25em 0.9em 0.25em 0.65em;
  border: 1px solid #c9a46a;
  border-radius: 999px;
  background: linear-gradient(180deg, #fbf3df, #f1e2c2);
  color: #5b3a1a;
  font-weight: 700;
  box-shadow:
    inset 0 1px 0 #fff,
    0 1px 0 rgba(120, 80, 30, 0.25);
}
.tool-chip:hover {
  border-color: #a8812f;
}
.install-icon {
  width: 1.3em;
  height: 1.3em;
  fill: none;
  stroke: #8e1b12;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.install-later {
  min-height: 2.5em;
  padding: 0 0.3em;
  border: none;
  background: none;
  color: #6b4a26;
  text-decoration: underline;
  text-underline-offset: 2px;
  opacity: 0.8;
}

/* Desktop vừa 1 màn hình: nút cài nằm góc trên phải thẻ thiết lập (cạnh chữ "Chế độ"), không làm thẻ cao thêm */
@media (min-width: 900px) and (min-height: 600px) {
  .panel.setup {
    position: relative;
  }
  .tools-row {
    position: absolute;
    top: calc(0.55em + var(--rod-h) * 0.5);
    right: 1.35em;
    margin: 0;
    font-size: 0.8em;
    gap: 0.6em;
  }
  .tool-chip {
    min-height: 2.2em;
  }
  .panel.rules {
    position: relative;
  }
  .tool-chip.transfer-inline {
    display: none;
  }
  .tool-chip.transfer-corner {
    display: inline-flex;
    position: absolute;
    top: calc(0.55em + var(--rod-h) * 0.5);
    right: 1.35em;
    font-size: 0.8em;
  }
  .install-later {
    min-height: 2.2em;
  }
}

.sound-lobby {
  display: none !important;
}
@media (max-width: 720px), (orientation: portrait) and (max-width: 1100px) {
  .sound-lobby {
    display: inline-flex !important;
  }
}

/* ---- Hoạt cảnh khi vào sảnh: mái hạ xuống, hoành phi buông xuống đung đưa,
        2 cánh cửa mở ra, 2 thẻ hiện dần ---- */
.roof {
  animation: roof-in 520ms ease-out both;
}
@keyframes roof-in {
  from {
    opacity: 0;
    transform: translateY(-14px);
  }
}
.plaque-wrap {
  transform-origin: 50% 0;
  animation: plaque-swing 1100ms cubic-bezier(0.25, 0.8, 0.3, 1) 120ms both;
}
@keyframes plaque-swing {
  0% {
    opacity: 0;
    transform: translateY(-24px) rotate(-4deg);
  }
  35% {
    opacity: 1;
    transform: translateY(0) rotate(2.5deg);
  }
  60% {
    transform: rotate(-1.4deg);
  }
  80% {
    transform: rotate(0.6deg);
  }
  100% {
    transform: none;
  }
}
.gleaf.left {
  animation: door-open-left 1100ms cubic-bezier(0.3, 0.7, 0.2, 1) 250ms both;
}
.gleaf.right {
  animation: door-open-right 1100ms cubic-bezier(0.3, 0.7, 0.2, 1) 250ms both;
}
@keyframes door-open-left {
  from {
    transform: rotateY(0deg);
  }
  to {
    transform: rotateY(32deg);
  }
}
@keyframes door-open-right {
  from {
    transform: rotateY(0deg);
  }
  to {
    transform: rotateY(-32deg);
  }
}
.scroll {
  --unroll-delay: 600ms;
}
.scroll-setup {
  --unroll-delay: 720ms;
}
.scroll > .scroll-rod {
  animation: rod-in 380ms cubic-bezier(0.3, 1.4, 0.5, 1) calc(var(--unroll-delay) - 300ms) backwards;
}
@keyframes rod-in {
  from {
    opacity: 0;
    transform: translateY(-10px) scaleX(0.6);
  }
}
.panel {
  animation: unroll 900ms cubic-bezier(0.45, 0.05, 0.25, 1) var(--unroll-delay) backwards;
}
@keyframes unroll {
  from {
    clip-path: inset(0 0 100% 0);
  }
  to {
    clip-path: inset(0 0 0 0);
  }
}
.scroll-tail {
  animation: tail-drop 1200ms cubic-bezier(0.45, 0.05, 0.25, 1) calc(var(--unroll-delay) - 300ms) backwards;
}
@keyframes tail-drop {
  0%,
  24.9% {
    opacity: 0;
    top: 0%;
  }
  25% {
    opacity: 1;
    top: 0%;
  }
  to {
    top: calc(100% - var(--rod-h) * 0.35);
  }
}

/* ---- Hoạt cảnh rời sảnh khi bấm "Chơi ngay"/"Tiếp tục":
        giấy cuốn ngược lên trục, trục rút đi, 2 cánh cửa khép, hoành phi kéo lên, cả sảnh mờ dần ---- */
.lobby.leaving {
  pointer-events: none;
  animation: lobby-fade 380ms ease-in 570ms forwards;
}
@keyframes lobby-fade {
  to {
    opacity: 0;
    transform: scale(0.985);
  }
}
.leaving .panel {
  animation: roll-up 460ms cubic-bezier(0.55, 0, 0.7, 0.4) forwards;
}
@keyframes roll-up {
  from {
    clip-path: inset(0 0 0 0);
  }
  to {
    clip-path: inset(0 0 100% 0);
  }
}
.leaving .scroll-tail {
  animation:
    tail-rise 460ms cubic-bezier(0.55, 0, 0.7, 0.4) forwards,
    fade-away 180ms ease-in 420ms forwards;
}
@keyframes tail-rise {
  from {
    top: calc(100% - var(--rod-h) * 0.35);
  }
  to {
    top: 0%;
  }
}
@keyframes fade-away {
  to {
    opacity: 0;
  }
}
.leaving .scroll > .scroll-rod {
  animation: rod-out 260ms ease-in 400ms forwards;
}
@keyframes rod-out {
  to {
    opacity: 0;
    transform: translateY(-8px) scaleX(0.6);
  }
}
.leaving .gleaf.left {
  animation: door-close-left 520ms ease-in-out 280ms forwards;
}
.leaving .gleaf.right {
  animation: door-close-right 520ms ease-in-out 280ms forwards;
}
@keyframes door-close-left {
  from {
    transform: rotateY(32deg);
  }
  to {
    transform: rotateY(0deg);
  }
}
@keyframes door-close-right {
  from {
    transform: rotateY(-32deg);
  }
  to {
    transform: rotateY(0deg);
  }
}
.leaving .plaque-wrap {
  animation: plaque-up 380ms ease-in 420ms forwards;
}
@keyframes plaque-up {
  to {
    opacity: 0;
    transform: translateY(-18px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .decor-piece,
  .hero-piece,
  .start::after,
  .roof,
  .plaque-wrap,
  .gleaf.left,
  .gleaf.right,
  .panel,
  .scroll > .scroll-rod,
  .scroll-tail,
  .tile-lock {
    animation: none;
  }
  .level-tiles .tile {
    transition: none;
  }
}
</style>
