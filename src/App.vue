<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import BoardView from './components/BoardView.vue'
import ConfirmDialog from './components/ConfirmDialog.vue'
import PlayerBar from './components/PlayerBar.vue'
import FenPanel from './components/FenPanel.vue'
import GameOverDialog from './components/GameOverDialog.vue'
import LobbyView, { type ColorChoice } from './components/LobbyView.vue'
import MoveList from './components/MoveList.vue'
import { moveToUci, toFen, uciToMove } from './core/fen'
import { capturedBy, createGame, currentPosition, gameResult, lastMove, playMove, undo, type Game } from './core/game'
import { movesToVietnamese } from './core/notation'
import { findKing, isInCheck, legalMovesFrom } from './core/rules'
import { opposite, type Color, type Square } from './core/types'
import { LEVELS, getLevel } from './engine/levels'
import { MinimaxEngine } from './engine/minimax/MinimaxEngine'
import { NO_MOVE, type Engine, type SearchInfo } from './engine/types'
import { MAX_LEVEL, clampLevel, isQualifyingWin, loadProgress, outcomeOfWin, saveProgress } from './progress'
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
/** Cấp cao nhất đã mở khoá (lưu localStorage). */
const maxUnlocked = ref(loadProgress().maxUnlockedLevel)
/** 0 = hai người chơi; 1..5 = đánh với máy ở cấp tương ứng. Cấp đã lưu mà còn khoá thì lùi về cấp đã mở. */
const opponent = ref<number>(clampLevel(saved.opponent, maxUnlocked.value))
watch([opponent, playerColor], () => saveSettings({ opponent: opponent.value, playerColor: playerColor.value }))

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

/** Huỷ lượt nghĩ đang chạy (khi đi lại, ván mới, đổi cấp/màu). */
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

/** Khi đánh với máy: đi lại tới lượt mình gần nhất (thường là 2 nửa nước). */
const undoPlies = computed(() => (vsAI.value && position.value.turn === playerColor.value ? 2 : 1))
const canUndo = computed(() => {
  if (thinking.value) return false
  const n = game.value.moves.length
  // Cầm Đen mà máy mới đi nước đầu tiên thì chưa có gì để đi lại
  return vsAI.value ? n >= undoPlies.value : n > 0
})

function onUndo() {
  if (!canUndo.value) return
  game.value = undo(game.value, undoPlies.value)
  selected.value = null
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
  if (gameInProgress.value) askConfirm('Bắt đầu ván mới?', 'Ván đang chơi sẽ mất.', 'Ván mới', onNewGame)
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

function startFromLobby(opts: { opponent: number; color: ColorChoice }) {
  const apply = () => {
    opponent.value = opts.opponent
    playerColor.value = opts.color === 'random' ? (Math.random() < 0.5 ? 'red' : 'black') : opts.color
    onNewGame()
    screen.value = 'game'
  }
  if (gameInProgress.value) askConfirm('Bắt đầu ván mới?', 'Ván đang chơi dở sẽ mất.', 'Ván mới', apply)
  else apply()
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

// ---- Phím tắt: Ctrl/Cmd+Z đi lại, Esc bỏ chọn quân ----

function onKeydown(e: KeyboardEvent) {
  if (screen.value !== 'game') return
  const target = e.target as HTMLElement | null
  if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
  if (confirmState.value || dialogOpen.value) return
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    onUndo()
  } else if (e.key === 'Escape') {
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
  <main class="app" :class="{ 'lobby-mode': screen === 'lobby' }">
    <LobbyView
      v-if="screen === 'lobby'"
      :opponent="opponent"
      :player-color="playerColor"
      :saved-game="savedGameInfo"
      :max-unlocked="maxUnlocked"
      @start="startFromLobby"
      @continue="screen = 'game'"
    />

    <header v-if="screen === 'game'" class="game-header">
      <button type="button" class="back" @click="backToLobby">← Sảnh</button>
      <h1>Cờ Tướng</h1>
      <span class="mode">{{ modeLabel }}</span>
    </header>

    <div v-if="screen === 'game'" class="layout">
      <div class="play">
        <div class="status" :class="{ over: isOver, thinking }" role="status">
          <span>{{ statusText }}</span>
          <span v-if="!isOver && inCheck" class="check-badge">Chiếu!</span>
        </div>

        <PlayerBar
          :name="barName(topColor)"
          :color="topColor"
          :active="!isOver && position.turn === topColor"
          :thinking="thinking && topColor === aiColor"
          :captured="capturedBy(game, topColor)"
        />

        <div class="board-wrap" :class="{ locked: thinking }">
          <BoardView
            :board="position.board"
            :selected="selected"
            :targets="targets"
            :last-move="last"
            :check-square="checkSquare"
            :flipped="playerColor === 'black'"
            @square-click="onSquareClick"
          />
        </div>

        <PlayerBar
          :name="barName(bottomColor)"
          :color="bottomColor"
          :active="!isOver && position.turn === bottomColor"
          :thinking="thinking && bottomColor === aiColor && vsAI"
          :captured="capturedBy(game, bottomColor)"
        />

        <div class="controls">
          <button type="button" :disabled="!canUndo" title="Ctrl+Z" @click="onUndo">↶ Đi lại</button>
          <button type="button" @click="requestNewGame">Ván mới</button>
        </div>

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
      @new-game="onDialogNewGame"
      @play-level="onDialogPlayLevel"
      @close="onDialogClose"
    />

    <ConfirmDialog
      :open="!!confirmState"
      :title="confirmState?.title ?? ''"
      :message="confirmState?.message ?? ''"
      :confirm-text="confirmState?.confirmText ?? ''"
      @confirm="onConfirm"
      @cancel="confirmState = null"
    />

    <footer class="credits">
      Phát hành theo giấy phép GPL-3.0. Cấp 5 dùng engine
      <a href="https://github.com/fairy-stockfish/Fairy-Stockfish" target="_blank" rel="noopener">Fairy-Stockfish</a>
      (bản WASM:
      <a href="https://github.com/fairy-stockfish/fairy-stockfish.wasm" target="_blank" rel="noopener">mã nguồn</a>,
      <a href="/engine/Copying.txt" target="_blank">giấy phép</a>,
      <a href="/engine/AUTHORS" target="_blank">tác giả</a>).
    </footer>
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
.layout {
  display: grid;
  grid-template-columns: minmax(0, 460px) 230px;
  gap: 12px;
  width: 100%;
  max-width: 710px;
  align-items: start;
}
.play {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.board-wrap {
  width: 100%;
}
.history {
  /* Cao bằng khoảng bàn cờ trên màn hình rộng */
  height: min(540px, 78vh);
  margin-top: 32px;
}
/* Màn hình hẹp (điện thoại, tablet dọc): lịch sử nước đi xuống dưới bàn cờ */
@media (max-width: 720px) {
  .app {
    padding: 8px 6px;
    gap: 6px;
  }
  .layout {
    grid-template-columns: minmax(0, 1fr);
    max-width: 460px;
  }
  .history {
    height: 180px;
    margin-top: 0;
  }
  h1 {
    font-size: 1.2rem;
  }
  .game-header {
    max-width: 460px;
  }
  .game-header h1 {
    font-size: 1.05rem;
  }
  .game-header .mode {
    font-size: 0.8rem;
  }
  .status {
    min-height: 24px;
    font-size: 0.95rem;
  }
}
h1 {
  margin: 0;
  font-size: 1.5rem;
  letter-spacing: 0.02em;
}
.game-header {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 8px;
  width: 100%;
  max-width: 710px;
}
.game-header h1 {
  font-size: 1.25rem;
}
.game-header .back {
  justify-self: start;
  font: inherit;
  min-height: 32px;
  padding: 3px 10px;
  border: 1px solid #8a6a43;
  border-radius: 8px;
  background: #fdf3dc;
  color: inherit;
  cursor: pointer;
}
.game-header .mode {
  justify-self: end;
  font-size: 0.9rem;
  opacity: 0.75;
  text-align: right;
}
.status {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 26px;
  font-size: 1rem;
  font-weight: 600;
}
.status.over {
  color: #8a1c1c;
}
.status.thinking {
  color: #1565c0;
}
.check-badge {
  background: #c62828;
  color: #fff;
  padding: 1px 10px;
  border-radius: 999px;
  animation: pulse 0.6s ease-in-out 2;
}
@keyframes pulse {
  50% {
    transform: scale(1.15);
  }
}
.board-wrap.locked {
  cursor: progress;
}
.board-wrap.locked .cell {
  cursor: progress;
}
.controls {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 8px;
}
.controls button {
  font: inherit;
  min-height: 36px;
  min-width: 56px;
  padding: 4px 12px;
  border: 1px solid #8a6a43;
  border-radius: 6px;
  background: #fdf3dc;
  color: inherit;
  cursor: pointer;
}
/* Màn hình cảm ứng: giữ nút đủ to để chạm */
@media (pointer: coarse) {
  .controls button {
    min-height: 40px;
  }
}
.controls button:disabled {
  opacity: 0.5;
  cursor: default;
}
.info {
  margin: 0;
  font-size: 0.9rem;
  opacity: 0.8;
  text-align: center;
}
.error {
  margin: 0;
  color: #b71c1c;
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
</style>
