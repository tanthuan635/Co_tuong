<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import BoardView from './components/BoardView.vue'
import ConfirmDialog from './components/ConfirmDialog.vue'
import PlayerBar from './components/PlayerBar.vue'
import FenPanel from './components/FenPanel.vue'
import GameOverDialog from './components/GameOverDialog.vue'
import LobbyView from './components/LobbyView.vue'
import MoveList from './components/MoveList.vue'
import MoveStrip from './components/MoveStrip.vue'
import UpdateToast from './components/UpdateToast.vue'
import SoundControls from './components/SoundControls.vue'
import { moveToUci, toFen, uciToMove } from './core/fen'
import { capturedBy, createGame, currentPosition, gameResult, lastMove, playMove, undo, undoPlies, type Game } from './core/game'
import { movesToVietnamese } from './core/notation'
import { findKing, isInCheck, legalMovesFrom } from './core/rules'
import { opposite, type Color, type ColorChoice, type Square } from './core/types'
import { LEVELS, getLevel } from './engine/levels'
import { MinimaxEngine } from './engine/minimax/MinimaxEngine'
import { NO_MOVE, type Engine, type SearchInfo } from './engine/types'
import { MAX_LEVEL, clampLevel, isQualifyingWin, loadProgress, outcomeOfWin, saveProgress } from './progress'
import { applyImport, type ProgressData } from './progressCode'
import { sfxCapture, sfxCheck, sfxDraw, sfxLose, sfxMove, sfxUnlock, sfxWin } from './audio/sfx'
import { clearSavedGame, loadSavedGame, loadSettings, saveGame, saveSettings } from './settings'

// Ván dở lần trước (nếu có) được khôi phục để "Tiếp tục" từ sảnh
const restored = loadSavedGame()
const saved = restored ?? loadSettings()

/** Màn hình hiện tại: sảnh (mặc định khi mở web) hoặc bàn cờ. */
const screen = ref<'lobby' | 'game'>('lobby')
const game = shallowRef<Game>(restored?.game ?? createGame())
const selected = ref<Square | null>(null)
/** Màu người chơi cầm (luôn ở phía dưới bàn cờ). */
const playerColor = ref<Color>(saved.playerColor)
/** Lựa chọn màu ở sảnh (Đỏ/Đen/Ngẫu nhiên), lưu cùng cài đặt và đi theo mã tiến độ. */
const colorChoice = ref<ColorChoice>(loadSettings().colorChoice ?? saved.playerColor)
/** Cấp cao nhất đã mở khoá (lưu localStorage). */
const maxUnlocked = ref(loadProgress().maxUnlockedLevel)
/** 0 = hai người chơi; 1..5 = đánh với máy ở cấp tương ứng. Cấp đã lưu mà còn khoá thì lùi về cấp đã mở. */
const opponent = ref<number>(clampLevel(saved.opponent, maxUnlocked.value))
watch([opponent, playerColor, colorChoice], () =>
  saveSettings({ opponent: opponent.value, playerColor: playerColor.value, colorChoice: colorChoice.value }),
)

const vsAI = computed(() => opponent.value > 0)
const aiColor = computed(() => opposite(playerColor.value))

const position = computed(() => currentPosition(game.value))
const result = computed(() => gameResult(game.value))
const isOver = computed(() => result.value.status !== 'ongoing')
const inCheck = computed(() => isInCheck(position.value, position.value.turn))

const selectedMoves = computed(() => (selected.value ? legalMovesFrom(position.value, selected.value) : []))
const targets = computed(() => selectedMoves.value.map((m) => m.to))
const checkSquare = computed(() => (inCheck.value ? findKing(position.value.board, position.value.turn) : null))
const last = computed(() => lastMove(game.value))
/** Ký hiệu Việt của từng nước đã đi. */
const notations = computed(() => movesToVietnamese(game.value.positions, game.value.moves))

const colorName = (c: Color) => (c === 'red' ? 'Đỏ' : 'Đen')
/** Tên hiển thị của một bên: khi đánh với máy thì gọi là "Bạn" / "Máy". */
const sideName = (c: Color) => (vsAI.value ? (c === playerColor.value ? 'Bạn' : 'Máy') : colorName(c))

const statusText = computed(() => {
  const r = result.value
  switch (r.status) {
    case 'ongoing':
      if (engineLoading.value) return `Đang tải engine... ${loadingSeconds.value}s`
      if (thinking.value) return 'Máy đang nghĩ...'
      return vsAI.value
        ? position.value.turn === playerColor.value
          ? `Lượt của bạn (${colorName(playerColor.value)})`
          : 'Lượt của máy'
        : `Lượt: ${colorName(position.value.turn)}`
    case 'checkmate':
      return `Chiếu bí! ${sideName(r.winner)} thắng`
    case 'stalemate':
      return `${sideName(position.value.turn)} hết nước đi. ${sideName(r.winner)} thắng`
    case 'perpetual-check': {
      const loser = opposite(r.winner)
      const who = vsAI.value ? ` (${sideName(loser)})` : ''
      return `${colorName(loser)}${who} thua do chiếu mãi`
    }
    case 'draw':
      return r.reason === 'repetition' ? 'Hoà: lặp lại cùng thế cờ 3 lần' : 'Hoà: 50 nước không ăn quân'
  }
})

// ---- Hộp thông báo kết thúc ván ----

const dialogOpen = ref(false)
/** Cấp vừa mở khoá nhờ ván vừa thắng (hiện trong hộp thông báo). */
const unlockedNow = ref<{ level: number; label: string } | null>(null)
/** Thắng cấp cao nhất khi đã mở hết các cấp. */
const championWin = ref(false)

watch(isOver, (over) => {
  unlockedNow.value = null
  championWin.value = false
  if (over && isQualifyingWin(game.value, opponent.value, playerColor.value)) {
    const outcome = outcomeOfWin(maxUnlocked.value, opponent.value)
    if (outcome.unlocked) {
      setUnlocked(outcome.maxUnlocked)
      unlockedNow.value = { level: outcome.unlocked, label: getLevel(outcome.unlocked).label }
    }
    championWin.value = outcome.champion
  }
  dialogOpen.value = over
})

/** Nhập mã tiến độ từ máy khác (sảnh đã hỏi xác nhận nếu cấp thấp hơn). */
function onImportProgress(data: ProgressData) {
  const next = applyImport(data)
  setUnlocked(next.maxUnlocked)
  opponent.value = next.opponent
  colorChoice.value = next.playerColor
  // "Ngẫu nhiên" thì giữ màu đang cầm; bốc thăm lại khi bấm Chơi ngay
  if (next.playerColor !== 'random') playerColor.value = next.playerColor
}

// ---- Âm thanh ----

/** Thời gian quân trượt (khớp transition 200 ms trong BoardView); giảm chuyển động thì phát ngay. */
const slideSeconds = () => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 0.19)
/** Số nửa nước của nước cuối cùng có phát tiếng: hết ván do chính nước này thì mới phát nhạc kết thúc. */
let lastSoundPly = -1
function onMoveAnimated(info: { capture: boolean; check: boolean }) {
  lastSoundPly = game.value.moves.length
  const d = slideSeconds()
  if (info.capture) sfxCapture(d)
  else sfxMove(d)
  if (info.check) sfxCheck(d + 0.12)
}
/** Nhạc kết thúc theo kết quả; mở khoá cấp mới thì thêm tiếng leng keng. */
function playOutcome(tone: 'win' | 'lose' | 'neutral', decisive: boolean, unlocked: boolean, delay: number) {
  if (tone === 'win' || (tone === 'neutral' && decisive)) sfxWin(delay)
  else if (tone === 'lose') sfxLose(delay)
  else sfxDraw(delay)
  if (unlocked) sfxUnlock(delay + 1.0)
}
watch(isOver, (over) => {
  // Chỉ khi ván vừa kết thúc bằng một nước đi thật (không phải load FEN / vào lại ván)
  if (!over || game.value.moves.length !== lastSoundPly) return
  playOutcome(
    gameOverText.value.tone,
    result.value.status !== 'draw',
    !!unlockedNow.value || championWin.value,
    slideSeconds() + 0.45,
  )
})

function setUnlocked(level: number) {
  maxUnlocked.value = level
  saveProgress({ maxUnlockedLevel: level })
  // Cấp đang chọn bị khoá (sau khi reset tiến độ) thì lùi về cấp cao nhất đã mở
  const clamped = clampLevel(opponent.value, level)
  if (clamped !== opponent.value) opponent.value = clamped
}

/** Nút "Chơi cấp N" trong hộp thông báo: vào ván mới ở cấp vừa mở, giữ màu quân. */
function playLevel(level: number) {
  opponent.value = level
  onNewGame()
}

// ---- Chế độ dev: xem thử hộp thông báo kết thúc ván (không đổi tiến độ thật) ----

type DialogState = {
  title: string
  detail: string
  tone: 'win' | 'lose' | 'neutral'
  unlocked: { level: number; label: string } | null
  champion: boolean
}
const dialogPreview = ref<DialogState | null>(null)

function previewDialog(kind: 'unlock' | 'champion' | 'lose' | 'draw') {
  const next = Math.min(MAX_LEVEL, Math.max(2, maxUnlocked.value + 1))
  playOutcome(kind === 'lose' ? 'lose' : kind === 'draw' ? 'neutral' : 'win', false, kind === 'unlock' || kind === 'champion', 0.05)
  if (kind === 'lose' || kind === 'draw') {
    dialogPreview.value =
      kind === 'lose'
        ? { title: 'Máy thắng!', detail: 'Đỏ bị chiếu bí.', tone: 'lose', unlocked: null, champion: false }
        : { title: 'Hoà!', detail: 'Thế cờ lặp lại 3 lần.', tone: 'neutral', unlocked: null, champion: false }
    return
  }
  dialogPreview.value = {
    title: 'Bạn thắng!',
    detail: 'Đen bị chiếu bí.',
    tone: 'win',
    unlocked: kind === 'unlock' ? { level: next, label: getLevel(next).label } : null,
    champion: kind === 'champion',
  }
}

/** Hộp thông báo đang hiện: bản xem thử (dev) hoặc kết quả ván thật. */
const dialogState = computed<DialogState>(
  () =>
    dialogPreview.value ?? {
      ...gameOverText.value,
      unlocked: unlockedNow.value,
      champion: championWin.value,
    },
)

// Ở chế độ xem thử, mọi nút trong hộp chỉ đóng hộp (không vào ván, không đổi tiến độ)
function onDialogNewGame() {
  if (dialogPreview.value) dialogPreview.value = null
  else onNewGame()
}
function onDialogPlayLevel(level: number) {
  if (dialogPreview.value) dialogPreview.value = null
  else playLevel(level)
}
function onDialogClose() {
  if (dialogPreview.value) dialogPreview.value = null
  else dialogOpen.value = false
}

const gameOverText = computed<{ title: string; detail: string; tone: 'win' | 'lose' | 'neutral' }>(() => {
  const r = result.value
  if (r.status === 'ongoing') return { title: '', detail: '', tone: 'neutral' }
  if (r.status === 'draw') {
    const detail = r.reason === 'repetition' ? 'Lặp lại cùng một thế cờ 3 lần.' : '50 nước liền không bên nào ăn quân.'
    return { title: 'Hoà', detail, tone: 'neutral' }
  }
  const loser = opposite(r.winner)
  const detail =
    r.status === 'checkmate'
      ? `${colorName(loser)} bị chiếu bí.`
      : r.status === 'stalemate'
        ? `${colorName(loser)} hết nước đi.`
        : `${colorName(loser)} thua do chiếu mãi.`
  if (!vsAI.value) return { title: `${colorName(r.winner)} thắng!`, detail, tone: 'neutral' }
  return r.winner === playerColor.value
    ? { title: 'Bạn thắng!', detail, tone: 'win' }
    : { title: 'Bạn thua', detail, tone: 'lose' }
})

// ---- Máy đánh ----

type EngineWithInfo = Engine & { lastInfo: SearchInfo | null }

const minimax = new MinimaxEngine()
/** Fairy-Stockfish (cấp 5) chỉ được tải khi cần: cả code lẫn file wasm. */
let fairy: EngineWithInfo | null = null
let fairyLoading: Promise<EngineWithInfo> | null = null
onBeforeUnmount(() => {
  minimax.dispose()
  fairy?.dispose()
})

const engineLoading = ref(false)
/** Số giây đã chờ tải engine, hiện trong dòng trạng thái. */
const loadingSeconds = ref(0)
let loadingTimer: ReturnType<typeof setInterval> | null = null
watch(engineLoading, (loading) => {
  if (loadingTimer) clearInterval(loadingTimer)
  loadingTimer = null
  loadingSeconds.value = 0
  if (loading) loadingTimer = setInterval(() => loadingSeconds.value++, 1000)
})
onBeforeUnmount(() => {
  if (loadingTimer) clearInterval(loadingTimer)
})
const thinking = ref(false)
const engineError = ref('')
/** Lỗi do cấp 5 không chạy được: hiện nút gợi ý chuyển sang cấp 4. */
const fairyFailed = ref(false)

function ensureFairy(): Promise<EngineWithInfo> {
  if (!fairyLoading) {
    engineLoading.value = true
    const loading = (async () => {
      const { FairyStockfishEngine } = await import('./engine/fairy/FairyStockfishEngine')
      fairy ??= new FairyStockfishEngine()
      await fairy.init()
      return fairy
    })()
    fairyLoading = loading
    loading
      .catch(() => {
        if (fairyLoading === loading) fairyLoading = null // cho phép thử lại
      })
      .finally(() => (engineLoading.value = false))
  }
  return fairyLoading
}

async function engineFor(level: number): Promise<EngineWithInfo> {
  return getLevel(level).engine === 'fairy' ? ensureFairy() : minimax
}

function showEngineError(level: number, e: unknown) {
  const msg = e instanceof Error ? e.message : String(e)
  if (getLevel(level).engine === 'fairy') {
    fairyFailed.value = true
    engineError.value = `Không dùng được cấp 5: ${msg} Bạn có thể chơi cấp 4 thay thế.`
  } else {
    engineError.value = `Lỗi engine: ${msg}`
  }
}
const lastInfo = ref<SearchInfo | null>(null)
/** Mỗi lần yêu cầu máy nghĩ có một mã riêng; kết quả cũ (sau undo, ván mới...) bị bỏ qua. */
let requestToken = 0
/** Máy nghĩ quá nhanh thì vẫn chờ tối thiểu chừng này để người chơi kịp thấy nước của mình. */
const MIN_THINK_MS = 350

const isAITurn = computed(() => vsAI.value && !isOver.value && position.value.turn === aiColor.value)
const boardLocked = computed(() => isOver.value || thinking.value || isAITurn.value)

async function askEngine() {
  const token = ++requestToken
  const requested = game.value
  const level = opponent.value
  thinking.value = true
  engineError.value = ''
  fairyFailed.value = false
  try {
    const engine = await engineFor(level)
    if (token !== requestToken) return
    const started = performance.now()
    const request = { startFen: toFen(requested.positions[0]!), moves: requested.moves.map(moveToUci) }
    const uci = await engine.getBestMove(request, { level })
    const wait = MIN_THINK_MS - (performance.now() - started)
    if (wait > 0) await new Promise((r) => setTimeout(r, wait))
    if (token !== requestToken || game.value !== requested) return
    lastInfo.value = engine.lastInfo
    if (uci !== NO_MOVE) game.value = playMove(requested, uciToMove(uci))
  } catch (e) {
    if (token !== requestToken) return
    const msg = e instanceof Error ? e.message : String(e)
    if (msg !== 'stopped') showEngineError(level, e)
  } finally {
    if (token === requestToken) thinking.value = false
  }
}

/** Huỷ lượt nghĩ đang chạy (ván mới, đổi cấp/màu). */
function cancelThinking() {
  requestToken++
  thinking.value = false
  minimax.stop()
  fairy?.stop()
}

// ---- Thao tác của người chơi ----

function onSquareClick(sq: Square) {
  if (boardLocked.value) return

  // Bấm vào ô đi được -> đi quân
  const move = selectedMoves.value.find((m) => m.to.row === sq.row && m.to.col === sq.col)
  if (move) {
    game.value = playMove(game.value, move)
    selected.value = null
    return
  }

  // Bấm vào quân của bên đang đi -> chọn (bấm lại lần nữa thì bỏ chọn)
  const piece = position.value.board[sq.row]?.[sq.col]
  const reselect = selected.value?.row === sq.row && selected.value?.col === sq.col
  selected.value = piece && piece.color === position.value.turn && !reselect ? sq : null
}

// ---- Đi lại ----

/** Bên của người chơi khi đánh với máy; null khi hai người chơi. */
const undoSide = computed(() => (vsAI.value ? playerColor.value : null))
/** Khoá khi máy đang nghĩ hoặc không còn nước nào để lùi (cầm Đen, máy mới đi nước đầu). */
const canUndo = computed(() => !thinking.value && undoPlies(game.value, undoSide.value) > 0)
/** Tăng mỗi lần đi lại để bàn cờ đặt quân ngay vào chỗ cũ (không trượt). */
const boardResetKey = ref(0)

function onUndo() {
  const k = undoPlies(game.value, undoSide.value)
  if (k === 0) return
  // Phòng hờ: nếu máy đang nghĩ thì huỷ lượt tìm của worker trước khi lùi
  if (thinking.value) cancelThinking()
  boardResetKey.value++
  game.value = undo(game.value, k)
  selected.value = null
  // Ván đã kết thúc thì đóng hộp thông báo, ván tiếp tục
  dialogOpen.value = false
}

function onNewGame() {
  dialogOpen.value = false
  cancelThinking()
  game.value = createGame()
  selected.value = null
  lastInfo.value = null
}

// ---- Xác nhận trước khi bỏ ván đang chơi ----

/** Ván đã có nước đi và chưa kết thúc. */
const gameInProgress = computed(() => game.value.moves.length > 0 && !isOver.value)
const confirmState = ref<{ title: string; message: string; confirmText: string; action: () => void } | null>(null)

function askConfirm(title: string, message: string, confirmText: string, action: () => void) {
  confirmState.value = { title, message, confirmText, action }
}

function onConfirm() {
  const action = confirmState.value?.action
  confirmState.value = null
  action?.()
}

function requestNewGame() {
  if (gameInProgress.value) askConfirm('Bắt đầu ván mới?', 'Ván đang chơi dở sẽ mất.', 'Ván mới', onNewGame)
  else onNewGame()
}

// ---- Sảnh ----

// Lưu ván đang chơi dở; ván đã xong hoặc chưa đi nước nào thì xoá
watch([game, opponent, playerColor], () => {
  if (gameInProgress.value) saveGame({ game: game.value, opponent: opponent.value, playerColor: playerColor.value })
  else clearSavedGame()
})

const modeLabel = computed(() => (vsAI.value ? `Cấp ${opponent.value} · ${levelLabel.value}` : 'Hai người chơi'))

const savedGameInfo = computed(() =>
  gameInProgress.value
    ? {
        title: vsAI.value ? `${modeLabel.value}, bạn cầm ${colorName(playerColor.value)}` : 'Hai người chơi',
        detail: `${game.value.moves.length} nửa nước`,
      }
    : null,
)

// Sảnh đã tự hỏi xác nhận khi còn ván dở, tới đây là vào ván mới luôn
function startFromLobby(opts: { opponent: number; color: ColorChoice }) {
  colorChoice.value = opts.color
  opponent.value = opts.opponent
  playerColor.value = opts.color === 'random' ? (Math.random() < 0.5 ? 'red' : 'black') : opts.color
  onNewGame()
  screen.value = 'game'
}

function backToLobby() {
  // Ván dở đã được lưu, quay lại sảnh có thể "Tiếp tục"
  cancelThinking()
  selected.value = null
  dialogOpen.value = false
  screen.value = 'lobby'
}

// ---- Thanh người chơi trên/dưới bàn cờ ----

const bottomColor = computed(() => playerColor.value)
const topColor = computed(() => opposite(playerColor.value))
const barName = (c: Color) => {
  if (!vsAI.value) return colorName(c)
  if (c === playerColor.value) return `Bạn (${colorName(c)})`
  return `Máy cấp ${opponent.value} · ${levelLabel.value}`
}

// ---- Phím tắt: Esc bỏ chọn quân ----

function onKeydown(e: KeyboardEvent) {
  if (screen.value !== 'game') return
  const target = e.target as HTMLElement | null
  if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
  if (confirmState.value || dialogOpen.value) return
  if (e.key === 'Escape') {
    selected.value = null
  }
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))

// Đổi cấp giữa ván: huỷ lượt nghĩ cũ (watcher bên dưới sẽ cho máy nghĩ lại với cấp mới).
// Phải khai báo trước watcher kích hoạt máy để chạy trước trong cùng một lượt cập nhật.
watch(opponent, (level) => {
  cancelThinking()
  selected.value = null
  engineError.value = ''
  fairyFailed.value = false
  // Chọn cấp 5 thì tải engine ngay để người chơi thấy trạng thái "Đang tải engine..."
  if (level > 0 && getLevel(level).engine === 'fairy') ensureFairy().catch((e) => showEngineError(level, e))
})

// Tới lượt máy thì cho máy nghĩ. Theo dõi cả game để bắt trường hợp ván mới / undo
// mà isAITurn không đổi giá trị (ví dụ máy cầm Đỏ và bấm Ván mới).
watch(
  [isAITurn, game, opponent, screen],
  () => {
    if (screen.value === 'game' && isAITurn.value && !thinking.value) void askEngine()
  },
  { immediate: true },
)

const levelLabel = computed(() => LEVELS.find((l) => l.level === opponent.value)?.label ?? '')

// ---- Công cụ dev: nhập/xuất FEN ----
const isDev = import.meta.env.DEV
const fenPanel = ref<InstanceType<typeof FenPanel> | null>(null)
const currentFen = computed(() => toFen(position.value))

function onLoadFen(fen: string) {
  try {
    const g = createGame(fen)
    const board = currentPosition(g).board
    if (!findKing(board, 'red') || !findKing(board, 'black')) throw new Error('Thiếu tướng')
    cancelThinking()
    game.value = g
    selected.value = null
  } catch (e) {
    fenPanel.value?.setError(e instanceof Error ? e.message : String(e))
  }
}
</script>

<template>
  <main class="app" :class="screen === 'lobby' ? 'lobby-mode' : 'game-mode'">
    <LobbyView
      v-if="screen === 'lobby'"
      :opponent="opponent"
      :player-color="playerColor"
      :color-choice="colorChoice"
      :saved-game="savedGameInfo"
      :max-unlocked="maxUnlocked"
      @start="startFromLobby"
      @import-progress="onImportProgress"
      @continue="screen = 'game'"
    />

    <header v-if="screen === 'game'" class="game-header">
      <button type="button" class="back" @click="backToLobby"><span aria-hidden="true">←</span> Sảnh</button>
      <div class="mini-plaque"><h1>Cờ Tướng</h1></div>
      <span class="mode">{{ modeLabel }}</span>
      <!-- Điện thoại: nút Ván mới lên đầu trang thay cho thẻ chế độ -->
      <button type="button" class="new-game-mini" @click="requestNewGame">Ván mới</button>
    </header>

    <!-- Màn rộng: bàn cờ bên trái, cột bên phải gồm người chơi trên, trạng thái, lịch sử, người chơi dưới, nút.
         Màn hẹp: xếp dọc, lịch sử xuống cuối. -->
    <div v-if="screen === 'game'" class="layout">
      <!-- Trạng thái chỉ dành cho trình đọc màn hình; trên giao diện đã có thanh người chơi, dấu Chiếu và hộp kết thúc -->
      <div class="status sr-only" role="status">
        {{ statusText }}<template v-if="!isOver && inCheck">. Chiếu!</template>
      </div>

      <PlayerBar
        class="bar-top"
        :name="barName(topColor)"
        :color="topColor"
        :active="!isOver && position.turn === topColor"
        :thinking="thinking && topColor === aiColor"
        :captured="capturedBy(game, topColor)"
      />

      <div class="board-wrap" :class="{ locked: thinking }">
        <div class="board-frame">
          <BoardView
            :board="position.board"
            :selected="selected"
            :targets="targets"
            :last-move="last"
            :check-square="checkSquare"
            :flipped="playerColor === 'black'"
            :reset-key="boardResetKey"
            @square-click="onSquareClick"
            @move-animated="onMoveAnimated"
          />
        </div>
      </div>

      <PlayerBar
        class="bar-bottom"
        :name="barName(bottomColor)"
        :color="bottomColor"
        :active="!isOver && position.turn === bottomColor"
        :thinking="thinking && bottomColor === aiColor && vsAI"
        :captured="capturedBy(game, bottomColor)"
      />

      <!-- Điện thoại / tablet dọc: dải nước đi viết tắt + nút Đi lại (đủ to để chạm) -->
      <div class="strip-row">
        <MoveStrip
          class="strip"
          :notations="notations"
          :first-turn="game.positions[0]!.turn"
          :first-number="game.positions[0]!.fullmoveNumber"
        />
        <button type="button" class="undo-btn undo-mini" :disabled="!canUndo" title="Đi lại" @click="onUndo">
          <span aria-hidden="true">↶</span> Đi lại
        </button>
      </div>

      <div class="controls">
        <button type="button" class="undo-btn" :disabled="!canUndo" title="Đi lại" @click="onUndo">
          <span aria-hidden="true">↶</span> Đi lại
        </button>
        <button type="button" class="new-game" @click="requestNewGame">Ván mới</button>
      </div>

      <div class="notes">
        <div class="notes-text">
        <p v-if="engineLoading" class="loading" aria-hidden="true">Đang tải engine... {{ loadingSeconds }}s</p>
        <p v-if="engineError" class="error">
          {{ engineError }}
          <button v-if="fairyFailed" type="button" class="link-button" @click="opponent = 4">Chuyển sang cấp 4</button>
        </p>
        <p class="info">
          Nước thứ {{ position.fullmoveNumber }}
          <template v-if="vsAI && lastInfo">
            · máy cấp {{ opponent }} ({{ levelLabel }}): độ sâu {{ lastInfo.depth }},
            {{ (lastInfo.timeMs / 1000).toFixed(2) }}s
          </template>
        </p>
        </div>
        <!-- Điện thoại / tablet dọc: nút âm thanh cạnh dòng "Nước thứ" -->
        <SoundControls class="sound-inline" align="right" />
      </div>

      <MoveList
        class="history"
        :notations="notations"
        :first-turn="game.positions[0]!.turn"
        :first-number="game.positions[0]!.fullmoveNumber"
      />
    </div>

    <FenPanel v-if="isDev && screen === 'game'" ref="fenPanel" :fen="currentFen" @load="onLoadFen" />
    <div v-if="isDev" class="dev-tools">
      <span>Tiến độ (dev): đã mở tới cấp {{ maxUnlocked }}</span>
      <button type="button" @click="setUnlocked(MAX_LEVEL)">Mở tất cả</button>
      <button type="button" @click="setUnlocked(1)">Reset tiến độ</button>
      <button type="button" @click="previewDialog('unlock')">Xem thử: mở khoá</button>
      <button type="button" @click="previewDialog('champion')">Xem thử: vô địch</button>
      <button type="button" @click="previewDialog('lose')">Xem thử: thua</button>
      <button type="button" @click="previewDialog('draw')">Xem thử: hoà</button>
    </div>

    <GameOverDialog
      :open="dialogOpen || !!dialogPreview"
      :title="dialogState.title"
      :detail="dialogState.detail"
      :tone="dialogState.tone"
      :unlocked="dialogState.unlocked"
      :champion="dialogState.champion"
      :can-undo="!dialogPreview && canUndo"
      @new-game="onDialogNewGame"
      @play-level="onDialogPlayLevel"
      @close="onDialogClose"
      @undo="onUndo"
    />

    <UpdateToast />

    <ConfirmDialog
      :open="!!confirmState"
      :title="confirmState?.title ?? ''"
      :message="confirmState?.message ?? ''"
      :confirm-text="confirmState?.confirmText ?? ''"
      @confirm="onConfirm"
      @cancel="confirmState = null"
    />

    <!-- Màn rộng: nút âm thanh ở đầu dòng chân trang (không làm trang cao thêm) -->
    <div class="footer-bar">
    <SoundControls class="sound-footer" />
    <footer class="credits">
      Phát hành theo giấy phép GPL-3.0. Cấp 5 dùng engine
      <a href="https://github.com/fairy-stockfish/Fairy-Stockfish" target="_blank" rel="noopener">Fairy-Stockfish</a>
      (bản WASM:
      <a href="https://github.com/fairy-stockfish/fairy-stockfish.wasm" target="_blank" rel="noopener">mã nguồn</a>,
      <a href="/engine/Copying.txt" target="_blank">giấy phép</a>,
      <a href="/engine/AUTHORS" target="_blank">tác giả</a>).
    </footer>
    </div>
  </main>
</template>

<style>
html {
  font-size: 14px;
}
body {
  margin: 0;
  font-family: system-ui, sans-serif;
  background: #f3ead8;
  color: #3a2a1a;
}
.app {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 12px;
}
/* Sảnh trên màn rộng đủ cao: trang cao đúng 1 màn hình, sảnh lấp phần còn lại (không cuộn).
   Màn thấp hơn 600px hoặc hẹp hơn 900px thì cuộn bình thường. */
@media (min-width: 900px) and (min-height: 600px) {
  .app.lobby-mode {
    box-sizing: border-box;
    /* min-height (không phải height): nếu nội dung vẫn cao hơn thì trang cuộn, không đè lên nhau */
    min-height: 100vh;
    min-height: 100dvh;
  }
}
/* ---- Màn chơi: cùng nền và chất liệu với sảnh (gỗ sơn mài đỏ, viền vàng, giấy dó) ---- */
.app.game-mode {
  /* Bàn cờ co theo chiều cao màn hình để cả màn chơi vừa một trang trên desktop */
  --board-w: max(340px, min(600px, calc((100vh - 156px) * 0.838), calc(100vw - 370px)));
  --table-pad: 18px;
  --side-w: 270px;
  --layout-w: calc(var(--board-w) + var(--side-w) + 18px + var(--table-pad) * 2);
  --gold: #e3bf62;
  --gold-dark: #a8812f;
  --lacquer: #7d1712;
  isolation: isolate;
}
.app.game-mode::before {
  content: '';
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background:
    radial-gradient(ellipse at 50% 35%, rgba(255, 248, 230, 0.85), rgba(243, 234, 216, 0) 65%),
    repeating-linear-gradient(0deg, rgba(91, 58, 26, 0.07) 0 1px, transparent 1px 56px),
    repeating-linear-gradient(90deg, rgba(91, 58, 26, 0.07) 0 1px, transparent 1px 56px),
    linear-gradient(160deg, #f6ecd6, #ecdcbc);
}
/* Vào ván sau khi sảnh mờ đi: bàn cờ hiện dần lên */
.game-header,
.layout {
  animation: game-in 360ms ease-out both;
}
@keyframes game-in {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .game-header,
  .layout {
    animation: none;
  }
}
h1 {
  margin: 0;
}

/* Đầu trang: nút về sảnh (gỗ) · hoành phi nhỏ · thẻ chế độ */
.game-header {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 8px;
  width: 100%;
  max-width: var(--layout-w);
}
.game-header .back {
  justify-self: start;
  font: inherit;
  font-weight: 600;
  min-height: 34px;
  padding: 3px 12px;
  border: 1px solid var(--gold-dark);
  border-radius: 8px;
  background:
    repeating-linear-gradient(92deg, rgba(0, 0, 0, 0.06) 0 2px, transparent 2px 8px),
    linear-gradient(180deg, #8a5a2b, #5b3a1a);
  color: #fdf3dc;
  box-shadow:
    inset 0 1px 0 rgba(255, 230, 180, 0.35),
    0 2px 0 #3a230e;
  cursor: pointer;
}
.game-header .back:active {
  transform: translateY(1px);
  box-shadow: inset 0 1px 0 rgba(255, 230, 180, 0.35);
}
.mini-plaque {
  padding: 2px 22px 5px;
  border-radius: 6px;
  background:
    repeating-linear-gradient(92deg, rgba(0, 0, 0, 0.05) 0 2px, transparent 2px 9px),
    radial-gradient(ellipse at 50% 30%, #a3241b, var(--lacquer) 55%, #560d09);
  border: 2px solid var(--gold);
  box-shadow:
    inset 0 0 0 2px #5a0e0a,
    inset 0 0 0 3px var(--gold-dark),
    0 0 0 2px #6b3f17,
    0 4px 10px rgba(60, 20, 10, 0.3);
}
.mini-plaque h1 {
  font-family: 'Pattaya', 'KaiTi', 'STKaiti', serif;
  font-weight: 400;
  font-size: 1.75rem;
  line-height: 1.25;
  white-space: nowrap;
  background: linear-gradient(180deg, #fff6c9 0%, #f3cf6b 45%, #c99232 75%, #f0cd70 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  filter: drop-shadow(0 1.5px 0 #3d0905);
}
.game-header .mode {
  justify-self: end;
  padding: 3px 10px;
  border-radius: 6px;
  background: #f6e7c6;
  border: 1px solid #c9a46a;
  font-size: 0.88rem;
  font-weight: 600;
  color: #5b3a1a;
  text-align: right;
}

/* Lưới màn chơi */
.layout {
  display: grid;
  grid-template-columns: var(--board-w) var(--side-w);
  grid-template-rows: auto minmax(0, 1fr) auto auto auto;
  grid-template-areas:
    'board top'
    'board history'
    'board bottom'
    'board controls'
    'board notes';
  column-gap: 18px;
  row-gap: 8px;
  width: 100%;
  max-width: var(--layout-w);
  box-sizing: border-box;
  /* Mặt bàn gỗ óc chó lớn phía sau bàn cờ và cột bên: vân gỗ dọc, mép vát, viền chỉ vàng */
  padding: var(--table-pad);
  border-radius: 18px;
  background:
    radial-gradient(ellipse at 30% 20%, rgba(255, 210, 150, 0.14), transparent 55%),
    repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.07) 0 2px, transparent 2px 7px),
    repeating-linear-gradient(87deg, rgba(255, 220, 170, 0.05) 0 1px, transparent 1px 17px),
    repeating-linear-gradient(93deg, rgba(0, 0, 0, 0.06) 0 3px, transparent 3px 29px),
    linear-gradient(160deg, #7a4a24, #5a3216 55%, #3f2110);
  box-shadow:
    inset 0 2px 0 rgba(255, 220, 170, 0.25),
    inset 0 0 0 6px #4a2a12,
    inset 0 0 0 7px rgba(227, 191, 98, 0.55),
    inset 0 0 24px rgba(0, 0, 0, 0.35),
    0 0 0 4px #2e180a,
    0 0 0 5px rgba(227, 191, 98, 0.35),
    0 20px 40px rgba(40, 20, 5, 0.4);
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
.bar-top {
  grid-area: top;
}
.bar-bottom {
  grid-area: bottom;
}
.controls {
  grid-area: controls;
}
/* Dải nước đi viết tắt và nút Ván mới nhỏ trên đầu trang: chỉ dùng trên điện thoại */
/* (chọn qua .app .layout để thắng display của style scoped trong component) */
.app .layout > .strip-row,
.new-game-mini {
  display: none;
}
/* Nút Đi lại: gỗ nâu viền vàng, cùng kiểu với nút Ván mới */
.undo-btn {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35em;
  font: inherit;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  min-height: 42px;
  padding: 4px 14px;
  border: none;
  border-radius: 10px;
  background:
    repeating-linear-gradient(92deg, rgba(0, 0, 0, 0.06) 0 2px, transparent 2px 8px),
    linear-gradient(180deg, #8a5a2b, #5b3a1a);
  color: #fdf3dc;
  box-shadow:
    inset 0 0 0 1.5px var(--gold),
    inset 0 2px 0 rgba(255, 230, 180, 0.3),
    0 3px 0 #3a230e,
    0 6px 14px rgba(60, 30, 10, 0.25);
  cursor: pointer;
  transition:
    transform 100ms,
    box-shadow 100ms,
    filter 120ms,
    opacity 150ms;
}
.undo-btn span {
  font-size: 1.25em;
  line-height: 1;
}
.undo-btn:hover:not(:disabled) {
  filter: brightness(1.1);
}
.undo-btn:active:not(:disabled) {
  transform: translateY(2px);
  box-shadow:
    inset 0 0 0 1.5px var(--gold),
    0 1px 0 #3a230e;
}
.undo-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.notes {
  grid-area: notes;
}
.history {
  grid-area: history;
  min-height: 0;
  /* Không cho nội dung lịch sử góp vào chiều cao hàng lưới: chiều cao do bàn cờ quyết định,
     khung Nước đi lấp đầy phần còn lại và tự cuộn bên trong */
  contain: size;
}
.board-wrap {
  grid-area: board;
  position: relative;
  align-self: start;
  min-width: 0;
}
.board-wrap.locked {
  cursor: progress;
}
.board-wrap.locked .cell {
  cursor: progress;
}
/* Khung bàn cờ: gỗ sơn mài đỏ, chỉ vàng kép, khung nâu ngoài cùng như hoành phi ở sảnh */
.board-frame {
  padding: 10px;
  border-radius: 12px;
  background:
    repeating-linear-gradient(92deg, rgba(0, 0, 0, 0.05) 0 2px, transparent 2px 9px),
    radial-gradient(ellipse at 50% 30%, #a3241b, var(--lacquer) 60%, #560d09);
  box-shadow:
    inset 0 0 0 2px var(--gold),
    inset 0 0 0 4px #5a0e0a,
    inset 0 0 0 5px var(--gold-dark),
    0 0 0 3px #6b3f17,
    0 0 0 4px var(--gold-dark),
    0 14px 28px rgba(60, 20, 10, 0.35);
}

/* Nút "Ván mới": sơn đỏ viền vàng */
.controls {
  display: flex;
  justify-content: center;
  gap: 8px;
}
.controls .new-game {
  flex: 1;
  font: inherit;
  min-height: 42px;
  padding: 4px 16px;
  border: none;
  border-radius: 10px;
  background: linear-gradient(180deg, #c8382b, #8e1b12);
  color: #fff3d6;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  box-shadow:
    inset 0 0 0 1.5px var(--gold),
    inset 0 2px 0 rgba(255, 220, 180, 0.35),
    0 3px 0 #5a0e0a,
    0 6px 14px rgba(120, 20, 10, 0.3);
  cursor: pointer;
  transition:
    transform 100ms,
    box-shadow 100ms,
    filter 120ms;
}
.controls .new-game:hover {
  filter: brightness(1.08);
}
.controls .new-game:active {
  transform: translateY(2px);
  box-shadow:
    inset 0 0 0 1.5px var(--gold),
    0 1px 0 #5a0e0a;
}
.notes {
  display: flex;
  align-items: center;
  gap: 8px;
}
.notes-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
/* Chân trang: nút âm thanh nằm tuyệt đối bên trái, dòng giấy phép vẫn ở giữa */
.footer-bar {
  position: relative;
  width: 100%;
  max-width: 1340px;
  display: flex;
  justify-content: center;
  align-items: center;
}
.app.game-mode .footer-bar {
  max-width: var(--layout-w);
}
.sound-footer {
  position: absolute;
  left: 4px;
  top: 50%;
  transform: translateY(-50%);
}
.sound-inline {
  display: none !important;
}
@media (max-width: 720px), (orientation: portrait) and (max-width: 1100px) {
  .sound-footer {
    display: none !important;
  }
  .notes .sound-inline {
    display: inline-flex !important;
  }
}
.info {
  margin: 0;
  font-size: 0.85rem;
  color: #f3e3c0;
  opacity: 0.85;
  text-align: center;
}
.loading {
  margin: 0;
  padding: 4px 8px;
  border-radius: 6px;
  background: #f6e7c6;
  color: #5b3a1a;
  font-size: 0.9rem;
  font-weight: 600;
  text-align: center;
}
.error {
  margin: 0;
  padding: 4px 8px;
  border-radius: 6px;
  background: #fdecea;
  color: #b71c1c;
}

/* Điện thoại và tablet dọc: xếp dọc, nút Ván mới trên đầu trang, dải nước đi viết tắt.
   Điện thoại xoay ngang / tablet ngang vẫn dùng bố cục desktop. */
@media (max-width: 720px), (orientation: portrait) and (max-width: 1100px) {
  .app {
    padding: 8px 6px;
    gap: 6px;
  }
  .app.game-mode {
    --layout-w: 460px;
    --table-pad: 8px;
  }
  .layout {
    border-radius: 12px;
  }
  .layout {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: none;
    grid-template-areas: 'top' 'board' 'bottom' 'strip' 'notes';
    row-gap: 6px;
  }
  .board-frame {
    padding: 6px;
    border-radius: 9px;
  }
  /* Điện thoại: bỏ cuộn lịch sử và nút Ván mới to; thay bằng dải nước đi gọn + nút nhỏ trên đầu trang */
  /* (khung Nước đi nếu hiện ở màn hẹp: chiều cao cố định, cuộn bên trong) */
  .history {
    contain: none;
    height: clamp(180px, 32vh, 320px);
  }
  .app .layout > .history,
  .controls,
  .game-header .mode {
    display: none;
  }
  .app .layout > .strip-row {
    display: flex;
    grid-area: strip;
    align-items: center;
    gap: 8px;
  }
  .strip-row .strip {
    flex: 1;
    min-width: 0;
  }
  .undo-mini {
    min-height: 44px;
    padding: 4px 10px;
    font-size: 0.85rem;
  }
  .new-game-mini {
    display: block;
    justify-self: end;
    font: inherit;
    font-size: 0.85rem;
    font-weight: 800;
    letter-spacing: 0.03em;
    text-transform: uppercase;
    min-height: 34px;
    padding: 3px 10px;
    border: none;
    border-radius: 8px;
    background: linear-gradient(180deg, #c8382b, #8e1b12);
    color: #fff3d6;
    box-shadow:
      inset 0 0 0 1.5px var(--gold),
      0 2px 0 #5a0e0a;
    cursor: pointer;
    white-space: nowrap;
  }
  .new-game-mini:active {
    transform: translateY(1px);
    box-shadow: inset 0 0 0 1.5px var(--gold);
  }
  .mini-plaque {
    padding: 1px 14px 3px;
  }
  .mini-plaque h1 {
    font-size: 1.35rem;
  }
  .game-header .mode {
    font-size: 0.78rem;
    padding: 2px 7px;
  }
  .game-header .back {
    padding: 3px 9px;
  }
}
.link-button {
  font: inherit;
  min-height: 30px;
  margin-left: 6px;
  padding: 2px 8px;
  border: 1px solid #b71c1c;
  border-radius: 6px;
  background: #fff;
  color: #b71c1c;
  cursor: pointer;
}
.dev-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  width: min(710px, 95vw);
  font-size: 0.8rem;
  opacity: 0.8;
}
.dev-tools button {
  font: inherit;
  padding: 2px 8px;
  cursor: pointer;
}
.credits {
  margin-top: 6px;
  max-width: 460px;
  font-size: 0.75rem;
  opacity: 0.7;
  text-align: center;
}
.credits a {
  color: inherit;
}
/* Tablet dọc: cùng bố cục điện thoại nhưng bàn cờ to theo chiều cao màn hình */
@media (min-width: 721px) and (max-width: 1100px) and (orientation: portrait) {
  .app {
    padding: 14px 16px;
    gap: 10px;
  }
  .app.game-mode {
    --layout-w: min(100%, 720px, calc((100vh - 335px) * 0.838 + 40px));
    --table-pad: 14px;
  }
  .layout {
    row-gap: 10px;
    border-radius: 16px;
  }
  .board-frame {
    padding: 10px;
  }
  .mini-plaque h1 {
    font-size: 1.75rem;
  }
  .new-game-mini {
    font-size: 0.95rem;
    padding: 4px 14px;
    min-height: 38px;
  }
}
</style>
