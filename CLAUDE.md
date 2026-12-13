# Cờ Tướng: web game chơi với máy

Web game cờ tướng (xiangqi), người chơi đánh với máy. Chạy hoàn toàn trên trình duyệt, **không có backend**, deploy lên Vercel.

Trao đổi với mình bằng **tiếng Việt**. Code, tên biến và commit message viết bằng tiếng Anh; comment viết tiếng Việt cũng được.

## Stack
- Vue 3 (`<script setup>`) + TypeScript (strict) + Vite
- Vitest cho unit test
- Bàn cờ vẽ bằng SVG (`src/components/BoardView.vue`)
- AI chạy trong Web Worker

## Lệnh
- `npm install`: cài package; postinstall chạy `scripts/copy-engine.mjs` copy Fairy-Stockfish vào `public/engine/`
- `npm run dev`: chạy dev server (có ô nhập/xuất FEN chỉ ở chế độ dev)
- `npm run test:run`: chạy test một lần
- `npm run typecheck`: kiểm tra kiểu
- `npm run build`: build production (`npm run preview` để chạy thử bản build, có header COOP/COEP)
- `npm run match:levels`: cho các cấp minimax đấu cặp (lâu, mặc định bị bỏ qua khi test)
- `npm run match:fairy`: cho Fairy-Stockfish (cấp 5 và skill 10/5/0) đấu với cấp 4 (rất lâu)
- `npm run test:webkit`: Playwright build + preview rồi kiểm tra trên WebKit (desktop và iPhone 14): cross-origin isolation, WASM SIMD, localStorage, chơi cấp 5. Cần `npx playwright install webkit` một lần.
- Lưu ý WebKit: tạo nhiều worker cùng một URL dưới COEP có thể bị chặn, nên luồng con của Fairy-Stockfish dùng URL riêng (`?w=n`) và script chính truyền dạng Blob (xem `engine/fairy/worker.ts`).

Trước khi báo xong một bước, **luôn chạy `npm run test:run` và `npm run typecheck`**, và cả hai phải pass.

## Kiến trúc

```
src/
  core/           # Luật cờ, KHÔNG phụ thuộc Vue hay DOM. Hàm thuần.
    types.ts      # Board, Piece, Move, Position + hệ toạ độ
    fen.ts        # parse/xuất FEN, chuyển Move <-> UCI
    rules.ts      # sinh nước đi, chiếu, chiếu bí, perft
    game.ts       # lịch sử ván, đi lại (undo, undoPlies), hoà lặp 3 lần, chiếu mãi
    notation.ts   # ký hiệu nước đi tiếng Việt ("Pháo 2 bình 5")
  engine/
    types.ts      # interface Engine + giao thức message với Worker
    levels.ts     # cấu hình 5 cấp độ
    minimax/      # AI tự viết (cấp 1-4): board.ts (mảng 1 chiều, make/unmake), eval.ts (PST + mop-up),
                  #   search.ts, params.ts, worker.ts, MinimaxEngine.ts, match.ts (bộ đấu cặp)
    fairy/        # Fairy-Stockfish WASM (cấp 5): worker.ts, FairyStockfishEngine.ts, support.ts, uci.ts
  components/     # BoardView (SVG, quân trượt), MoveList, GameOverDialog, FenPanel (dev)
  settings.ts     # lưu cấp độ + màu quân (kèm lựa chọn Ngẫu nhiên: colorChoice) + ván dở vào localStorage
  progress.ts     # mở khoá cấp độ (maxUnlockedLevel, localStorage): hàm thuần + test
  progressCode.ts # mã chuyển tiến độ CT-XXXX-XXXX: mã hoá/giải mã, checksum, quy tắc nhập (hàm thuần + test)
  pwa/            # đăng ký service worker, nút cài đặt (install.ts có test)
  audio/          # âm thanh tự sinh: context.ts (AudioContext dùng chung), sfx.ts, music.ts, melody.ts (có test), pluck.ts, settings.ts (có test)
  App.vue
scripts/copy-engine.mjs   # postinstall: copy engine vào public/engine/ (file .js/.wasm bị gitignore)
docs/                     # ảnh chụp màn hình cho README
```

Tất cả các bước 1–5 trong lộ trình đã xong. README.md có kiến trúc, bảng cấp độ, perft và kết quả đấu cặp.

### Quy ước quan trọng
- **Toạ độ:** `board[row][col]`, row 0 là phía Đen (trên), row 9 là phía Đỏ (dưới). Đỏ đi trước. Xem `core/types.ts`.
- **FEN:** theo chuẩn Fairy-Stockfish (`k a b n r c p`, `w` là lượt Đỏ). **Nước đi giữa game và engine luôn ở dạng UCI** (`h3e3`, hàng 1–10, hàng 1 ở phía Đỏ).
- `core/` không được import gì từ Vue, `components/` hay `engine/`.
- Mọi AI đều implement interface `Engine` trong `engine/types.ts`. UI chỉ gọi qua interface này.
- `getBestMove` nhận `{ startFen, moves }` (thế bắt đầu + các nước UCI đã đi, như `position fen ... moves ...` của UCI), để engine biết lịch sử ván và tránh hoà do lặp nước.
- AI không bao giờ chạy trên main thread.

## Luật cờ cần đúng (dễ sai)
- Tướng và Sĩ chỉ đi trong cung 3×3. Tướng đi 1 ô ngang/dọc, Sĩ đi 1 ô chéo.
- **Lộ mặt tướng:** hai tướng không được đứng cùng cột mà giữa không có quân nào. Nước đi tạo ra thế đó là không hợp lệ.
- Tượng đi chéo 2 ô, **bị cản nếu có quân ở mắt tượng**, và **không được qua sông**.
- Mã đi hình chữ L, **bị cản chân** nếu ô liền kề theo hướng đi thẳng có quân.
- Pháo đi như Xe khi không ăn. Khi ăn **phải nhảy qua đúng 1 quân** (ngòi).
- Tốt chưa qua sông chỉ đi thẳng 1 ô. Qua sông rồi thì đi thẳng hoặc ngang 1 ô. Tốt không bao giờ đi lùi.
- **Hết nước đi hợp lệ là thua** (khác cờ vua, không có hoà do hết nước).
- Nước đi khiến tướng mình bị chiếu là không hợp lệ.
- Thế cờ lặp lại 3 lần: bên chiếu ở mọi nước trong đoạn lặp thì **thua do chiếu mãi**, còn lại hoà. Chưa có luật đuổi mãi. Minimax áp cùng luật trong search.
- 100 nửa nước liền không ăn quân thì hoà.

## Lộ trình

### Bước 1: Luật cờ (`core/rules.ts`)
Hiện thực các hàm trong `rules.ts`. Viết test kỹ trong `core/rules.test.ts`:
- Số nước đi hợp lệ ở thế ban đầu = **44**.
- Perft từ thế ban đầu: depth 1 = 44, depth 2 = 1920, depth 3 = 79666. Thêm hàm `perft()` để test.
- Test riêng cho từng luật dễ sai ở trên (cản chân mã, mắt tượng, ngòi pháo, lộ mặt tướng, tượng không qua sông, tốt qua sông).
- Test chiếu bí và hết nước đi.

### Bước 2: Chơi 2 người trên giao diện
- Click chọn quân, hiện chấm ở các ô đi được, click để đi.
- Đánh dấu nước vừa đi, báo "Chiếu!", báo kết thúc ván.
- Đi lại, ván mới, lật bàn cờ (chọn cầm Đỏ hay Đen).

### Bước 3: AI minimax (`engine/minimax/`), cấp 1–4
- Negamax + alpha-beta, iterative deepening, sắp xếp nước đi (ưu tiên nước ăn quân theo MVV-LVA).
- Hàm đánh giá: giá trị quân + bảng điểm vị trí (piece-square table) cho từng loại quân.
- Quiescence search cho các nước ăn quân, để tránh hiệu ứng đường chân trời.
- Chạy trong Worker (`minimax/worker.ts`), class `MinimaxEngine implements Engine`.
- Cấp độ lấy theo `levels.ts` (chuyển thành tham số search qua `minimax/params.ts`):

  | Cấp | Tên | Cấu hình |
  |---|---|---|
  | 1 | Gà | minimax độ sâu 1, **tắt quiescence**, 50% số nước chọn ngẫu nhiên trong khoảng 350 điểm so với nước tốt nhất (thỉnh thoảng hớ quân thật) |
  | 2 | Dễ | độ sâu 3, có quiescence, 50% số nước chọn ngẫu nhiên trong khoảng 50 điểm |
  | 3 | Trung bình | độ sâu 6 |
  | 4 | Khó | không giới hạn độ sâu, giới hạn thời gian 2 giây |
  | 5 | Trùm | Fairy-Stockfish, skill 20, 3 giây/nước (Bước 4) |
- Test: AI phải thấy được chiếu bí 1 nước, và không bỏ không quân lớn.

### Bước 4: Fairy-Stockfish (`engine/fairy/`), cấp 5
- Dùng bản WASM của Fairy-Stockfish. **Hỏi mình trước khi cài package**, và kiểm tra tên package/cách load trên npm cho đúng.
- Giao tiếp qua UCI: `uci` → `setoption name UCI_Variant value xiangqi` → `setoption name Skill Level value N` → `position fen ...` → `go movetime ...` → đọc `bestmove`.
- Lazy-load engine, chỉ tải khi chọn cấp 5. Hiện trạng thái "Đang tải engine...".
- Header COOP/COEP cấu hình trong `vite.config.ts` (dev, preview) và `vercel.json` (cần cho `SharedArrayBuffer`).
- **Đã làm:** package `fairy-stockfish-nnue.wasm@1.1.12` (GPL-3.0, bản pthreads, cần SharedArrayBuffer + WASM SIMD, **không có bản đơn luồng**). `scripts/copy-engine.mjs` (postinstall) copy engine vào `public/engine/` để tự host; file `.js`/`.wasm` ở đó bị gitignore. Cấu hình: Threads = min(số nhân - 1, 4), Hash 32 MB, Use NNUE = false. Trình duyệt thiếu SIMD hoặc cross-origin isolation thì báo lỗi và gợi ý cấp 4 (không treo). Repo phát hành theo GPL-3.0, có dòng ghi công Fairy-Stockfish ở chân trang.

### Bước 5: Hoàn thiện (đã xong)
- 5a: luật chiếu mãi (core + search), mop-up eval cho tàn cuộc, đấu lại các cặp cấp độ.
- 5b: lịch sử nước đi ký hiệu Việt, quân trượt 200 ms (tôn trọng prefers-reduced-motion), responsive tới 360 px (nút 44 px, lịch sử xuống dưới bàn cờ khi hẹp), hộp thông báo kết thúc ván, lưu cài đặt vào localStorage, README, chuẩn bị deploy Vercel.
- Đo sức mạnh: `npm run match:levels`, `npm run match:fairy`. Cấp 4 mạnh ngang Fairy-Stockfish skill 10.

### Deploy
- Vercel: `vercel.json` đặt `npm ci` + `npm run build`, xuất `dist/`, header COOP/COEP cho mọi trang, `application/wasm` cho `/engine/*.wasm`, cache dài cho `/assets/`.
- Đã kiểm tra build sạch từ bản clone mới (`npm ci` + build) và import đúng chữ hoa/thường (Linux phân biệt).

### Mở khoá cấp độ (`src/progress.ts`)
- `maxUnlockedLevel` (mặc định 1) lưu ở key `co-tuong:progress:v1`. Thắng máy ở cấp N = maxUnlockedLevel thì mở N+1 (tối đa 5); thắng cấp thấp hơn không đổi gì.
- Chỉ tính khi đánh với máy, ván bắt đầu từ thế cờ ban đầu (load FEN thì không), người chơi thắng do chiếu bí / đối phương hết nước / đối phương chiếu mãi.
- Cài đặt đã lưu mà chọn cấp chưa mở thì lùi về cấp cao nhất đã mở. Sảnh hiện cấp khoá (mờ, ổ khoá, "Thắng cấp N để mở"). Hộp kết thúc ván hiện "Đã mở khoá cấp…" + nút "Chơi cấp N", thắng cấp 5 khi đã mở hết thì chúc mừng riêng.
- Chế độ dev: nút "Mở tất cả" / "Reset tiến độ". `test:webkit` dùng `page.addInitScript` đặt maxUnlockedLevel = 5 để test được cấp 5.

### Âm thanh (`src/audio/`)
- Không dùng file âm thanh. Một AudioContext dùng chung, tạo sau thao tác đầu tiên (`installAudioUnlock` trong main.ts). Bus hiệu ứng và bus nhạc đi qua một DynamicsCompressor.
- Tiếng đi quân: `BoardView` phát sự kiện `moveAnimated` chỉ khi đó là một nước đi thật (cùng điều kiện với hiệu ứng trượt), App phát `sfxMove`/`sfxCapture` trễ 0,19 s cho khớp lúc quân tới ô. Load FEN / ván mới / vào lại ván không phát.
- Nhạc kết thúc chỉ phát khi ván vừa kết thúc bằng một nước đi trong phiên này (`lastSoundPly`).
- Test e2e đọc nhật ký `window.__coTuongAudioLog` (`logSound` trong context.ts). WebKit của Playwright trên Windows không có Web Audio.
- Nhạc nền 2 bè: đàn tranh (giai điệu, `generateMelody`) + sáo (bè, `generateHarmony`, neo theo thời điểm bắt đầu mỗi lô 8 câu). Thông số: `MUSIC_PARAMS` (music.ts), `DEFAULT_MELODY` / `DEFAULT_HARMONY` (melody.ts), xem README.

### Đi lại (undo)
- `undoPlies(game, side)` trong `core/game.ts` (có test): đánh với máy (`side` = màu người chơi) lùi về thế gần nhất tới lượt người chơi, không có thì 0 (nút khoá); hai người (`side` = null) lùi 1.
- Nút "Đi lại" cạnh "Ván mới" (desktop), cạnh dải nước đi trên điện thoại (cao 44 px), và trong hộp kết thúc ván. Khoá khi máy đang nghĩ; nếu vẫn gọi được thì `cancelThinking()` trước.
- Đi lại tăng `boardResetKey` -> `BoardView` đặt quân ngay vào chỗ cũ (không trượt, không coi là nước đi).
- Khung "Nước đi" trên desktop dùng `contain: size`: chiều cao hàng lưới do bàn cờ quyết định, danh sách cuộn bên trong (`.scroller` có `min-height: 0`).

### Mã tiến độ (`src/progressCode.ts`)
- `CT-` + 8 ký tự, bảng chữ 31 ký tự (bỏ 0/O, 1/I/L): [phiên bản][5 ký tự dữ liệu][2 ký tự kiểm tra]. Dữ liệu = (cấp đã mở 1–5, đối thủ 0–5, màu Đỏ/Đen/Ngẫu nhiên) xáo bằng phép nhân khả nghịch mod 31⁵; kiểm tra = tổng có trọng số mod 31 (bắt mọi lỗi sai 1 ký tự).
- Đổi định dạng thì tăng `CODE_VERSION` và vẫn đọc được v1; mã có phiên bản lớn hơn thì báo "phiên bản mới hơn".
- Quy tắc nhập: cấp cao hơn áp dụng ngay; thấp hơn/bằng thì hỏi (nút "Không" focus sẵn). Cài đặt áp dụng qua `applyImport` (đối thủ kẹp về cấp đã mở).
- Giao diện: `TransferDialog.vue` (dùng khung chung `ScrollDialog.vue`; nút trong slot dùng class `scroll-btn`). Nút mở ở sảnh: `.transfer-inline` (điện thoại) và `.transfer-corner` (desktop, góc thẻ luật).

### PWA và offline
- Manifest `public/manifest.webmanifest`, icon SVG trong `public/icons/`; sửa SVG xong thì chạy `node scripts/make-icons.mjs` để xuất lại PNG.
- Service worker tự viết (không dùng vite-plugin-pwa): `scripts/sw-template.js` + plugin `scripts/sw-plugin.mjs` sinh `dist/sw.js` (precache mọi file, phiên bản = băm nội dung + template). Chỉ đăng ký ở bản build (`src/pwa/serviceWorker.ts`).
- Service worker luôn gắn lại COOP/COEP vào response và dùng `ignoreVary` khi tra cache (server có thể trả `Vary: Origin`, thẻ `<script crossorigin>` gửi Origin nên không khớp). Bỏ một trong hai thì offline hỏng hoặc mất cross-origin isolation (cấp 5 hỏng).
- Không tự skipWaiting: có bản mới thì `UpdateToast` hiện "Có phiên bản mới, bấm để tải lại".
- Phiên bản `sw.js` = băm nội dung (template + mọi file của `dist/`), không dùng version trong package.json. Lần cài đầu nhận ra bằng `!reg.active` (không dựa vào controller: WebKit gán controller trước khi báo installed, Shift+F5 thì không có controller).
- `scripts/build-mark.mjs`: chỉ cho test, `CO_TUONG_BUILD_MARK=X` gắn `<meta name="co-tuong-build-mark">` vào index.html. `e2e/pwa-update.spec.ts` build A/B thật và kiểm tra cập nhật.
- Nút cài ở sảnh: `src/pwa/install.ts` (hàm thuần có test). iOS mở hướng dẫn kèm hình `IosInstallArt`. "Để sau" lưu ở key `co-tuong:install-dismissed:v1`, 7 ngày.
- `npm run test:webkit` gồm cả `e2e/offline.spec.ts`, `e2e/progress-code.spec.ts`, `e2e/movelist-undo.spec.ts`, `e2e/pwa-update.spec.ts` và `e2e/sound.spec.ts`.

### Chưa làm / để sau
- Luật đuổi mãi; đồng hồ.
- `npm audit` còn lỗ hổng ở devDependencies (vitest, vue-tsc); chỉ sửa được khi nâng vitest 4 / vue-tsc 3, đang để sau theo yêu cầu.

## Cách làm việc
- Làm **từng bước một**, xong bước nào thì dừng lại tóm tắt và chờ mình xác nhận rồi mới sang bước tiếp.
- Ưu tiên đúng luật trước, tối ưu tốc độ sau.
- Commit nhỏ, mỗi commit một việc.
