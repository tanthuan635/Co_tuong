# Cờ Tướng

Web game cờ tướng chơi với máy, chạy hoàn toàn trên trình duyệt (không có backend). Có 5 cấp độ: 4 cấp dùng AI minimax tự viết, cấp cao nhất dùng [Fairy-Stockfish](https://github.com/fairy-stockfish/Fairy-Stockfish) biên dịch sang WebAssembly.

<p align="center">
  <img src="docs/screenshot-desktop.jpg" alt="Giao diện trên máy tính: bàn cờ và lịch sử nước đi" width="640">
  &nbsp;
  <img src="docs/screenshot-mobile.jpg" alt="Giao diện trên điện thoại" width="220">
</p>

## Tính năng

- Đủ luật cờ tướng: cản chân mã, mắt tượng, ngòi pháo, lộ mặt tướng, tốt qua sông, hết nước đi là thua.
- Hoà khi lặp lại cùng thế cờ 3 lần; **chiếu mãi thì thua** (bản đơn giản, chưa có luật đuổi mãi); hoà sau 50 nước không ăn quân.
- Chơi với máy (5 cấp) hoặc 2 người trên cùng máy; chọn cầm Đỏ hay Đen (bàn cờ tự lật).
- Chấm gợi ý nước đi, đánh dấu nước vừa đi, báo "Chiếu!", hộp thông báo kết thúc ván kèm lý do.
- Lịch sử nước đi theo **ký hiệu Việt** ("Pháo 2 bình 5", "Mã 8 tiến 7", "Xe trước tiến 2"); trên điện thoại là một dải ngang viết tắt ("P2-5", "M8.7", "Xt.2").
- **Đi lại:** đánh với máy thì lùi về lượt gần nhất của mình (thường là 2 nửa nước; cầm Đen mà máy mới đi nước đầu thì chưa đi lại được), hai người chơi thì lùi 1 nửa nước. Khoá khi máy đang nghĩ. Ván đã kết thúc vẫn đi lại được (hộp thông báo có nút "Đi lại"), luật mở khoá không đổi. Quân hiện ngay ở vị trí cũ, không trượt.
- Ván mới, quay về sảnh (ván dở được lưu để chơi tiếp).
- Hiệu ứng: quân nhấc lên khi chọn, trượt và nảy khi đặt xuống, quân bị ăn bay ra, vệt nước vừa đi, dấu "Chiếu!"; sảnh mở cổng và cuộn giấy, hộp kết thúc ván dạng cuộn (thua thì ngả xám rồi bị xé). Tắt hết nếu hệ điều hành bật "giảm chuyển động".
- Giao diện co giãn tới điện thoại 360 px; nhớ cấp độ và màu quân đã chọn.
- **Mở khoá cấp độ:** người mới chỉ chơi được cấp 1; thắng máy ở cấp cao nhất đã mở thì mở cấp kế tiếp (thắng cấp 5 khi đã mở hết thì có lời chúc mừng riêng). Chỉ tính ván đánh với máy bắt đầu từ thế cờ ban đầu. Tiến độ lưu trong trình duyệt (localStorage), không cần tài khoản.
- Sảnh game: chọn chế độ, cấp độ, màu quân; ván dở được tự lưu để chơi tiếp.
- **Âm thanh tự sinh** (không dùng file): tiếng quân gỗ, ăn quân, chiêng khi chiếu, nhạc thắng/thua/hoà, leng keng mở khoá; nhạc nền đàn tranh ngũ cung có sáo thổi bè (mặc định tắt). Xem mục [Âm thanh](#âm-thanh).
- **Chuyển tiến độ sang máy khác** bằng mã ngắn dạng `CT-XXXX-XXXX` (không cần tài khoản hay máy chủ). Xem mục [Mã tiến độ](#mã-tiến-độ).
- **Cài như app (PWA), chơi được khi không có mạng**, kể cả cấp 5. Xem mục [PWA và chơi offline](#pwa-và-chơi-offline).

## Cấp độ

| Cấp | Tên | Engine | Cấu hình |
|---|---|---|---|
| 1 | Gà | minimax | độ sâu 1, **không** quiescence, 50% số nước chọn ngẫu nhiên trong khoảng 350 điểm so với nước tốt nhất (thỉnh thoảng hớ quân thật) |
| 2 | Dễ | minimax | độ sâu 3, 50% số nước chọn ngẫu nhiên trong khoảng 50 điểm |
| 3 | Trung bình | minimax | độ sâu 6 |
| 4 | Khó | minimax | không giới hạn độ sâu, 2 giây/nước |
| 5 | Trùm | Fairy-Stockfish | skill 20, eval cổ điển, 3 giây/nước |

**AI tự viết mạnh ngang Fairy-Stockfish skill 10 (6 ván, 2 giây/nước, eval cổ điển).**

## Kiến trúc

```
src/
  core/          Luật cờ: hàm thuần, không phụ thuộc Vue/DOM
    types.ts       Board, Piece, Move, Position + hệ toạ độ
    fen.ts         FEN (chuẩn Fairy-Stockfish) và nước đi UCI
    rules.ts       sinh nước đi, chiếu, chiếu bí, perft
    game.ts        lịch sử ván, đi lại (undo), hoà lặp 3 lần, chiếu mãi
    notation.ts    ký hiệu nước đi tiếng Việt
  engine/
    types.ts       interface Engine + giao thức với Worker
    levels.ts      cấu hình 5 cấp độ
    minimax/       AI tự viết (cấp 1–4), chạy trong Web Worker
    fairy/         Fairy-Stockfish WASM (cấp 5), chạy trong Web Worker
  components/    Component Vue (bàn cờ SVG, lịch sử nước đi, hộp thông báo...)
  App.vue
```

- **core** là nguồn sự thật về luật; UI và trọng tài trong bộ đấu cặp đều gọi vào đây.
- **engine**: mọi AI implement cùng một interface, UI chỉ làm việc qua interface này:

  ```ts
  interface Engine {
    init(): Promise<void>
    getBestMove(game: { startFen: string; moves: string[] }, opts: { level: number }): Promise<string> // UCI
    stop(): void
    dispose(): void
  }
  ```

  Engine nhận thế bắt đầu + danh sách nước (giống `position fen ... moves ...` của UCI) nên biết lịch sử ván để tránh lặp nước.
- **AI không bao giờ chạy trên main thread.** Minimax chạy trong một Worker riêng. Fairy-Stockfish chạy trong Worker và tự tạo thêm luồng con (pthreads).
- **Minimax** dùng bàn cờ mảng 1 chiều với make/unmake tại chỗ, zobrist hashing, negamax + alpha-beta (PVS), iterative deepening có giới hạn thời gian, bảng hoán vị, sắp xếp nước (MVV-LVA, killer, history), null-move pruning, gia hạn khi bị chiếu, quiescence search, phát hiện lặp nước và chiếu mãi trong cây search, và mop-up eval cho tàn cuộc chênh lệch.
- **Fairy-Stockfish** chỉ được tải khi chọn cấp 5. Bản WASM dùng pthreads nên cần `SharedArrayBuffer`, tức là trang phải bật cross-origin isolation (header COOP/COEP) và trình duyệt hỗ trợ WASM SIMD. Nếu thiếu, game báo lỗi rõ ràng và gợi ý chơi cấp 4.

## Kiểm thử và đo đạc

`npm run test:run` chạy 244 test (luật, FEN, ký hiệu, engine, mở khoá cấp độ, PWA, mã tiến độ, âm thanh).

**Perft** từ thế ban đầu (số thế cờ ở độ sâu n):

| Độ sâu | Kết quả | `core/rules.ts` | Bàn cờ của engine |
|---|---|---|---|
| 1 | 44 | ✓ | ✓ |
| 2 | 1 920 | ✓ | ✓ |
| 3 | 79 666 | ✓ (khoảng 0,4 s) | ✓ |
| 4 | 3 290 240 | | ✓ (khoảng 0,3–0,5 s) |

**Đấu cặp** (`npm run match:levels`, `npm run match:fairy`): mỗi cặp đánh từ nhiều khai cuộc khác nhau, đổi màu luân phiên; trọng tài dùng luật của `core/game.ts`. Kết quả tính theo góc nhìn bên đứng trước.

| Cặp | Số ván | Thắng / Hoà / Thua |
|---|---|---|
| Cấp 2 vs cấp 1 | 10 | 10 / 0 / 0 |
| Cấp 3 vs cấp 2 | 10 | 10 / 0 / 0 |
| Cấp 4 vs cấp 3 | 10 | 7 / 3 / 0 |
| Cấp 5 (3 s/nước) vs cấp 4 | 6 | 6 / 0 / 0 |
| Fairy-Stockfish skill 20 vs cấp 4 (2 s/nước) | 6 | 4 / 2 / 0 |
| Fairy-Stockfish skill 10 vs cấp 4 (2 s/nước) | 6 | 1 / 3 / 2 |
| Fairy-Stockfish skill 5 vs cấp 4 (2 s/nước) | 6 | 0 / 0 / 6 |
| Fairy-Stockfish skill 0 vs cấp 4 (2 s/nước) | 6 | 0 / 0 / 6 |

Cặp 2–1, 3–2 và các trận với skill 0/5/10/20 được đo trước khi thêm luật chiếu mãi và mop-up eval; cặp 4–3 và 5–4 đo với luật hiện tại. Đo trên một máy 12 luồng; Fairy-Stockfish dùng 4 luồng, minimax 1 luồng. Thời gian nghĩ trung bình: cấp 1 dưới 1 ms, cấp 2 khoảng 10 ms, cấp 3 khoảng 150 ms, cấp 4 khoảng 1,9 s, cấp 5 khoảng 2,8 s.

## Cách chạy

Cần Node.js 20 trở lên.

```bash
npm install          # cũng copy engine Fairy-Stockfish vào public/engine/ (postinstall)
npm run dev          # dev server, http://localhost:5173
npm run test:run     # chạy test
npm run typecheck    # kiểm tra kiểu
npm run build        # build production vào dist/
npm run preview      # chạy thử bản build (có header COOP/COEP)
npm run match:levels # đấu cặp các cấp minimax (lâu, khoảng 25 phút)
npm run match:fairy  # Fairy-Stockfish vs cấp 4 (rất lâu, khoảng 1 giờ)
npm run test:webkit  # build + kiểm tra trên WebKit (engine của Safari), khổ desktop và iPhone 14, có test offline
```

Ở chế độ dev có thêm ô nhập/xuất FEN để load thế cờ bất kỳ.

### Deploy lên Vercel

Nối repo GitHub vào Vercel là đủ; cấu hình nằm sẵn trong `vercel.json`: build bằng `npm ci` + `npm run build`, xuất `dist/`, header COOP/COEP cho mọi trang và MIME `application/wasm` cho file engine. Engine được tự host trong `public/engine/` (không dùng CDN, vì COEP chặn tài nguyên khác nguồn).

## Âm thanh

Mọi âm thanh đều tự sinh bằng Web Audio API, không có file âm thanh nào (`src/audio/`).

- **Hiệu ứng** (`sfx.ts`): đi quân là tiếng "cạch" gỗ (nhiễu qua lọc bandpass + tiếng thịch trầm, cao độ lệch ngẫu nhiên mỗi lần); ăn quân là hai lớp va mạnh hơn; chiếu tướng là chiêng nhỏ (họa âm không điều hoà); thắng là chuỗi nốt ngũ cung đi lên, thua là nốt trầm đi xuống, hoà là hai nốt quãng năm; mở khoá cấp mới thêm tiếng leng keng; bấm nút ở sảnh có tiếng "tách" rất nhẹ. Các tiếng đều có đỉnh trong khoảng -6 đến -8,5 dBFS (đã đo), qua một bộ nén nhẹ nên không chói.
- **Đúng lúc:** tiếng đi quân phát khi quân trượt tới ô (sau 190 ms, khớp hiệu ứng trượt 200 ms; bật "giảm chuyển động" thì phát ngay). Máy đi cũng có tiếng. Load FEN, ván mới hay vào lại ván dở thì im.
- **Chính sách autoplay:** một AudioContext dùng chung, chỉ tạo và resume sau thao tác đầu tiên của người chơi (iOS Safari cũng mở được). Trình duyệt không có Web Audio thì im lặng, không lỗi.
- **Nhạc nền** (`music.ts`, `melody.ts`, `pluck.ts`): tiếng gảy kiểu đàn tranh bằng Karplus-Strong (dựng sẵn AudioBuffer cho từng nốt), thang ngũ cung C D E G A trong 2 quãng tám. Giai điệu sinh ngẫu nhiên có seed: chủ yếu đi bậc liền kề, đôi khi nhảy quãng, câu 4–8 nốt kết ở C hoặc G rồi nghỉ, thỉnh thoảng có nốt luyến; không nốt nào lặp quá 3 lần liền (hàm thuần, có test). Phía sau có **sáo trúc thổi bè**: nốt ngân dài thấp hơn giai điệu 2–3 bậc ngũ cung, đổi nốt mỗi 2 phách, đi liền mạch, không trùng nốt với đàn tranh; trong quãng nghỉ giữa các câu, sáo thỉnh thoảng "đáp" lại bằng nốt kết câu (hàm thuần `generateHarmony`, có test). Tiếng sáo: sóng sin + chút tam giác, có hơi thổi, vibrato vào muộn, vang nhiều hơn đàn tranh để nằm phía sau. Nền là drone nốt C trầm rất nhỏ, reverb tự sinh (ConvolverNode). Ở âm lượng nhạc mặc định, nhạc nền có đỉnh khoảng -15 dBFS, nhỏ hơn hiệu ứng 7–8 dB. Mặc định tắt, bật/tắt có fade 1,5 giây, tự dừng khi tab bị ẩn.
- **Cài đặt:** nút gỗ [loa] bật/tắt hiệu ứng, [♪] bật/tắt nhạc, [thanh trượt] mở bảng âm lượng. Màn rộng: ở đầu dòng chân trang; điện thoại/tablet dọc: dưới nút Chơi ngay ở sảnh và cạnh dòng "Nước thứ" khi chơi. Lưu ở key `co-tuong:audio:v1`. Mã chuyển tiến độ không chứa cài đặt âm thanh.

**Chỉnh nhạc nền** trong `MUSIC_PARAMS` (`src/audio/music.ts`):

| Thông số | Mặc định | Ý nghĩa |
|---|---|---|
| `bpm` | 65 | Nhịp độ (phách/phút) |
| `melody.restMin`, `melody.restMax` | 2, 4 | Độ thưa: số phách nghỉ giữa các câu |
| `seed` | 2026 | Cùng seed thì cùng bản nhạc |
| `reverbSeconds` | 2,8 | Độ dài đuôi vang |
| `reverbWet` | 0,32 | Tỉ lệ tiếng vang (0..1) |
| `droneLevel` | 0,05 | Âm lượng drone C trầm |
| `musicGain` | 0,55 | Nhạc nhỏ hơn hiệu ứng bao nhiêu |
| `fadeSeconds` | 1,5 | Thời gian fade khi bật/tắt |
| `fluteLevel` | 0,2 | Âm lượng sáo so với đàn tranh |
| `fluteReverb` | 0,55 | Độ vang của sáo (càng cao càng lùi về sau) |
| `harmony.holdBeats` | 2 | Mỗi nốt bè dài bao nhiêu phách |
| `harmony.echoChance` | 0,5 | Xác suất sáo đáp trong quãng nghỉ |

Thêm các quy tắc giai điệu trong `DEFAULT_MELODY` (`src/audio/melody.ts`): độ dài câu, xác suất đi bậc / cách bậc / nhảy quãng, xác suất luyến.

## Mã tiến độ

Ở sảnh có nút **"Chuyển tiến độ"** (điện thoại: dưới nút Chơi ngay; máy tính: góc thẻ Luật cơ bản). Hộp thoại có 2 phần:

- **Xuất:** hiện mã của máy này, nút "Sao chép" (Clipboard API, không được thì dùng cách cũ, cuối cùng là bôi đen mã để tự chép) và "Chia sẻ" nếu trình duyệt có `navigator.share`.
- **Nhập:** gõ mã từ máy khác. Cấp trong mã cao hơn thì áp dụng ngay ("Đã mở khoá tới cấp N"); thấp hơn hoặc bằng thì hỏi lại, mặc định là không. Cấp đang chọn và màu quân trong mã cũng được áp dụng, cấp đang chọn không vượt quá cấp đã mở.

Định dạng (`src/progressCode.ts`, hàm thuần có test):

- `CT-` + 8 ký tự, bảng chữ 31 ký tự `23456789ABCDEFGHJKMNPQRSTUVWXYZ` (bỏ 0/O, 1/I/L cho dễ đọc và gõ tay). Nhập không phân biệt hoa thường, bỏ qua khoảng trắng và dấu gạch, có hay không có chữ `CT` đều được.
- Ký tự 1 là phiên bản định dạng (v1); 5 ký tự kế là dữ liệu (cấp đã mở, đối thủ đang chọn, màu quân Đỏ/Đen/Ngẫu nhiên) được xáo bằng phép nhân khả nghịch modulo 31⁵; 2 ký tự cuối là tổng kiểm tra có trọng số modulo 31. Vì 31 là số nguyên tố, gõ sai bất kỳ 1 ký tự nào (hoặc đảo 2 ký tự liền nhau) đều bị phát hiện. Checksum chỉ để bắt gõ nhầm, không chống gian lận.
- Mã sai, hỏng, rỗng hoặc phiên bản lạ đều báo lỗi tiếng Việt, không crash.
- Chạy hoàn toàn trên máy nên dùng được cả khi offline và ở chế độ app.

## PWA và chơi offline

- **Cài đặt:** ở sảnh có nút "Thêm vào màn hình chính". Trên Chrome/Edge/Android nút mở hộp cài của trình duyệt (sự kiện `beforeinstallprompt`); trên iPhone/iPad (không có API cài) nút mở hộp hướng dẫn: Chia sẻ → "Thêm vào MH chính". Đang mở ở chế độ app hoặc trình duyệt không hỗ trợ cài thì nút ẩn. Bấm "Để sau" thì 7 ngày sau mới hiện lại.
- **Manifest:** `public/manifest.webmanifest` (standalone, màn hình dọc). Icon vẽ bằng SVG trong `public/icons/` (quân 帥 trên nền sơn mài đỏ, viền vàng); các file PNG 192/512, maskable 512 và apple-touch-icon 180 xuất bằng `node scripts/make-icons.mjs` (dùng Playwright có sẵn).
- **Service worker tự viết** (không dùng thư viện): `scripts/sw-template.js`. Lúc build, plugin `scripts/sw-plugin.mjs` sinh `dist/sw.js` kèm danh sách mọi file của bản build (kể cả engine Fairy-Stockfish, wasm khoảng 1,6 MB) và mã phiên bản băm theo nội dung. Lần tải đầu precache toàn bộ, từ đó app chạy từ cache.
- **Offline vẫn cross-origin isolated:** mọi response service worker trả về đều được gắn lại header COOP/COEP, nên khi mất mạng `crossOriginIsolated` vẫn là `true` và cấp 5 (cần `SharedArrayBuffer`) vẫn chạy. Đã kiểm tra trên WebKit và Chromium, kể cả khi tắt hẳn server.
- **Cập nhật:** `sw.js` mang mã phiên bản = băm SHA-256 của template service worker và mọi file trong `dist/` (đường dẫn + nội dung), sinh lại sau mỗi lần build, không phụ thuộc version trong `package.json`. Nội dung đổi thì `sw.js` đổi, build lại y nguyên thì không đổi (không báo cập nhật giả). Trình duyệt tải lại `sw.js` không qua cache (`updateViaCache: "none"`, Vercel trả `Cache-Control: no-cache`), kiểm tra khi mở trang, khi quay lại tab và mỗi 30 phút. Có bản mới thì hiện thông báo nhỏ "Có phiên bản mới, bấm để tải lại"; không bao giờ tự tải lại giữa ván. Bấm vào thì bản mới được kích hoạt, trang tải lại, cache cũ bị xoá.
- Service worker chỉ đăng ký ở bản build (`npm run build` rồi `npm run preview`), không chạy ở `npm run dev`.
- `npm run test:webkit` có thêm bài kiểm tra offline (`e2e/offline.spec.ts`): manifest và icon hợp lệ, service worker cài xong, mất mạng thì trang vẫn mở, vẫn cross-origin isolated, nhập được mã tiến độ và chơi được cấp 1. `e2e/progress-code.spec.ts` xuất mã ở một máy (context) rồi nhập ở máy mới có localStorage trống. `e2e/pwa-update.spec.ts` tự build 2 bản A, B (biến môi trường `CO_TUONG_BUILD_MARK` gắn một thẻ meta để hai bản khác nhau), cài A, đổi server sang B rồi kiểm tra thông báo cập nhật và việc lên bản B; test này bỏ qua khi chạy với `BASE_URL`. `e2e/sound.spec.ts` kiểm tra tiếng phát đúng lúc qua nhật ký (WebKit bản Playwright cho Windows không có Web Audio nên chỉ kiểm tra được logic và không lỗi).

## Ghi công và giấy phép

- Cấp 5 dùng [Fairy-Stockfish](https://github.com/fairy-stockfish/Fairy-Stockfish) của Fabian Fichter và các cộng tác viên, qua bản WebAssembly [fairy-stockfish.wasm](https://github.com/fairy-stockfish/fairy-stockfish.wasm) (package npm `fairy-stockfish-nnue.wasm`), phát hành theo GPL-3.0. Giấy phép và danh sách tác giả của engine nằm trong `public/engine/Copying.txt` và `public/engine/AUTHORS`.
- Tiêu đề "Cờ Tướng" dùng font [Pattaya](https://fonts.google.com/specimen/Pattaya) (Cadson Demak, giấy phép SIL Open Font License 1.1), tự host qua package `@fontsource/pattaya`.
- Mã nguồn của project này phát hành theo **GNU General Public License v3.0**, xem [LICENSE](LICENSE).
