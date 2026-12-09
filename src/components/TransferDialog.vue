<script setup lang="ts">
// Hộp "Chuyển tiến độ": xuất mã (sao chép / chia sẻ) và nhập mã từ máy khác.
// Chạy hoàn toàn trên máy (không cần mạng), nên dùng được cả khi offline và ở chế độ app.
import { computed, ref, watch } from 'vue'
import type { ColorChoice } from '../core/types'
import { getLevel } from '../engine/levels'
import {
  decodeProgress,
  encodeProgress,
  importedMessage,
  planImport,
  type ImportPlan,
  type ProgressData,
} from '../progressCode'
import ConfirmDialog from './ConfirmDialog.vue'
import ScrollDialog from './ScrollDialog.vue'

const props = defineProps<{
  open: boolean
  maxUnlocked: number
  /** Lựa chọn đang có ở sảnh: 0 = hai người, 1..5 = cấp máy. */
  opponent: number
  playerColor: ColorChoice
}>()
const emit = defineEmits<{ close: []; apply: [data: ProgressData] }>()

const code = computed(() =>
  encodeProgress({ maxUnlocked: props.maxUnlocked, opponent: props.opponent, playerColor: props.playerColor }),
)
const summary = computed(() => {
  const mode = props.opponent === 0 ? 'chế độ hai người' : `cấp ${props.opponent} (${getLevel(props.opponent).label})`
  return `Đã mở tới cấp ${props.maxUnlocked} · đang chọn ${mode} · ${props.playerColor === 'random' ? 'màu ngẫu nhiên' : `cầm ${props.playerColor === 'red' ? 'Đỏ' : 'Đen'}`}`
})

// ---- Xuất ----
const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
const copyMsg = ref('')
const codeEl = ref<HTMLElement | null>(null)
let copyTimer = 0

function flash(msg: string) {
  copyMsg.value = msg
  window.clearTimeout(copyTimer)
  copyTimer = window.setTimeout(() => (copyMsg.value = ''), 2500)
}

/** Bôi đen mã để người chơi tự sao chép khi trình duyệt không cho ghi clipboard. */
function selectCode() {
  const el = codeEl.value
  const sel = window.getSelection()
  if (!el || !sel) return
  const range = document.createRange()
  range.selectNodeContents(el)
  sel.removeAllRanges()
  sel.addRange(range)
}

async function copy() {
  try {
    await navigator.clipboard.writeText(code.value)
    flash('Đã sao chép mã.')
    return
  } catch {
    // Không có Clipboard API (http, trình duyệt cũ...): thử cách cũ bằng textarea ẩn
  }
  let ok = false
  try {
    const ta = document.createElement('textarea')
    ta.value = code.value
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    ok = document.execCommand('copy')
    ta.remove()
  } catch {
    ok = false
  }
  if (ok) flash('Đã sao chép mã.')
  else {
    selectCode()
    flash('Không sao chép tự động được, mã đã được bôi đen để bạn tự sao chép.')
  }
}

async function share() {
  try {
    await navigator.share({ title: 'Cờ Tướng', text: `Mã tiến độ Cờ Tướng của mình: ${code.value}` })
  } catch {
    // Người chơi huỷ chia sẻ hoặc trình duyệt từ chối: không cần báo gì
  }
}

// ---- Nhập ----
const input = ref('')
const error = ref('')
const success = ref('')
const pending = ref<{ data: ProgressData; plan: ImportPlan & { question: string } } | null>(null)

watch(
  () => props.open,
  (open) => {
    if (open) {
      input.value = ''
      error.value = ''
      success.value = ''
      copyMsg.value = ''
    }
  },
)
// Gõ lại thì xoá thông báo cũ (ô trống sau khi nhập thành công thì giữ lời báo)
watch(input, (v) => {
  error.value = ''
  if (v) success.value = ''
})

function onImport() {
  success.value = ''
  const r = decodeProgress(input.value)
  if (!r.ok) {
    error.value = r.error
    return
  }
  const plan = planImport(props.maxUnlocked, r.data)
  if (plan.kind === 'upgrade') apply(r.data, plan)
  // Cấp thấp hơn hoặc bằng: hỏi lại, nút "Không" được chọn sẵn
  else pending.value = { data: r.data, plan }
}

function apply(data: ProgressData, plan: ImportPlan) {
  emit('apply', data)
  input.value = ''
  success.value = importedMessage(plan)
}

function confirmPending() {
  const p = pending.value
  pending.value = null
  if (p) apply(p.data, p.plan)
}
</script>

<template>
  <ScrollDialog :open="open" title="Chuyển tiến độ" seal="傳" wide describedby="transfer-intro" @dismiss="emit('close')">
    <p id="transfer-intro" class="intro">Dùng mã này để tiếp tục trên điện thoại hoặc máy tính khác.</p>

    <section class="part" aria-labelledby="export-title">
      <h3 id="export-title">Mã của bạn</h3>
      <div ref="codeEl" class="code" aria-label="Mã tiến độ" tabindex="0">{{ code }}</div>
      <div class="code-summary">{{ summary }}</div>
      <div class="row">
        <button type="button" class="scroll-btn primary" @click="copy">Sao chép</button>
        <button v-if="canShare" type="button" class="scroll-btn" @click="share">Chia sẻ</button>
      </div>
      <div class="feedback" role="status" aria-live="polite">{{ copyMsg }}</div>
    </section>

    <section class="part import" aria-labelledby="import-title">
      <h3 id="import-title"><label for="progress-code-input">Nhập mã từ máy khác</label></h3>
      <form class="import-row" @submit.prevent="onImport">
        <input
          id="progress-code-input"
          v-model="input"
          type="text"
          inputmode="text"
          placeholder="CT-XXXX-XXXX"
          autocomplete="off"
          autocapitalize="characters"
          autocorrect="off"
          spellcheck="false"
          maxlength="40"
          :aria-invalid="!!error"
          aria-describedby="progress-code-msg"
        />
        <button type="submit" class="scroll-btn primary">Nhập</button>
      </form>
      <div id="progress-code-msg" class="msg" :class="{ error: !!error, success: !error && !!success }" role="alert">
        {{ error || success }}
      </div>
    </section>

    <template #actions="{ finish }">
      <button type="button" class="scroll-btn" @click="finish(() => emit('close'))">Đóng</button>
    </template>
  </ScrollDialog>

  <ConfirmDialog
    :open="!!pending"
    :title="pending?.plan.kind === 'lower' ? 'Mã có cấp thấp hơn' : 'Mã có cùng cấp'"
    :message="pending?.plan.question ?? ''"
    confirm-text="Vẫn dùng"
    cancel-text="Không"
    @confirm="confirmPending"
    @cancel="pending = null"
  />
</template>

<style scoped>
.intro {
  font-size: 0.95rem;
}
.part {
  margin: 0 0 10px;
  padding: 10px 10px 8px;
  border-radius: 10px;
  background: rgba(255, 250, 238, 0.7);
  border: 1px solid rgba(185, 135, 40, 0.45);
}
h3 {
  margin: 0 0 6px;
  font-size: 0.82rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #6b4520;
}
/* Mã to, rõ: chữ đậm, cách đều, khung đỏ như con dấu */
.code {
  display: inline-block;
  padding: 6px 14px;
  border: 2px solid #b3241a;
  border-radius: 8px;
  background: #fffaf0;
  color: #8e1b12;
  font: 800 clamp(1.45rem, 7vw, 1.9rem) / 1.2 ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
  letter-spacing: 0.08em;
  white-space: nowrap;
  user-select: all;
  box-shadow: inset 0 0 0 3px #fffaf0, inset 0 0 0 4px rgba(179, 36, 26, 0.35);
}
.code-summary {
  margin: 6px 0 8px;
  font-size: 0.8rem;
  opacity: 0.75;
}
.row {
  display: flex;
  justify-content: center;
  gap: 8px;
}
.feedback {
  min-height: 1.3em;
  margin-top: 4px;
  font-size: 0.85rem;
  color: #1f6b2a;
}
.import-row {
  display: flex;
  gap: 8px;
}
.import-row input {
  flex: 1;
  min-width: 0;
  min-height: 40px;
  padding: 4px 10px;
  border: 1.5px solid #b08a5a;
  border-radius: 8px;
  background: #fff;
  color: #3b2412;
  font: 700 1.05rem ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.import-row input::placeholder {
  color: #b9a07a;
  font-weight: 400;
}
.import-row input:focus-visible {
  outline: 2px solid #b3241a;
  outline-offset: 1px;
}
.import-row input[aria-invalid='true'] {
  border-color: #c62828;
  background: #fff6f5;
}
.import-row .scroll-btn {
  min-width: 72px;
}
.msg {
  min-height: 1.3em;
  margin-top: 6px;
  font-size: 0.88rem;
  text-align: left;
}
.msg.error {
  color: #b71c1c;
  font-weight: 600;
}
.msg.success {
  color: #1f6b2a;
  font-weight: 700;
}
</style>
