# Cờ Tướng: web game chơi với máy

Web game cờ tướng (xiangqi), người chơi đánh với máy. Chạy hoàn toàn trên trình duyệt, **không có backend**, deploy lên Vercel.

Trao đổi với mình bằng **tiếng Việt**. Code, tên biến và commit message viết bằng tiếng Anh; comment viết tiếng Việt cũng được.

## Stack
- Vue 3 (`<script setup>`) + TypeScript (strict) + Vite
- Vitest cho unit test
- Bàn cờ vẽ bằng SVG (`src/components/BoardView.vue`)
- AI chạy trong Web Worker

## Lệnh
- `npm run dev`: chạy dev server
- `npm run test:run`: chạy test một lần
- `npm run typecheck`: kiểm tra kiểu
- `npm run build`: build production (`npm run preview` để chạy thử bản build, có header COOP/COEP)
- `npm run match:levels`: cho các cấp minimax đấu cặp (lâu, mặc định bị bỏ qua khi test)
- `npm run match:fairy`: cho Fairy-Stockfish (cấp 5 và skill 10/5/0) đấu với cấp 4 (rất lâu)

Trước khi báo xong một bước, **luôn chạy `npm run test:run` và `npm run typecheck`**, và cả hai phải pass.

## Kiến trúc

```
src/
  core/           # Luật cờ, KHÔNG phụ thuộc Vue hay DOM. Hàm thuần.
    types.ts      # Board, Piece, Move, Position + hệ toạ độ
    fen.ts        # parse/xuất FEN, chuyển Move <-> UCI   (đã xong + có test)
    rules.ts      # sinh nước đi, chiếu, chiếu bí          (xong)
    game.ts       # lịch sử ván, undo, hoà lặp 3 lần       (xong)
  engine/
    types.ts      # interface Engine + giao thức message với Worker
    levels.ts     # cấu hình 5 cấp độ
    minimax/      # AI tự viết (cấp 1-4)                     (xong)
    fairy/        # wrapper Fairy-Stockfish WASM (cấp 5)     (xong)
  components/     # Component Vue
  App.vue
```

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
- Undo, ván mới, lật bàn cờ (chọn cầm Đỏ hay Đen).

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
- Header COOP/COEP đã cấu hình sẵn trong `vite.config.ts` và `vercel.json` (cần cho `SharedArrayBuffer`). Nếu không có cross-origin isolation thì fallback sang bản đơn luồng.
- **Đã làm:** package `fairy-stockfish-nnue.wasm@1.1.12` (GPL-3.0, bản pthreads, cần SharedArrayBuffer + WASM SIMD, **không có bản đơn luồng**). `scripts/copy-engine.mjs` (postinstall) copy engine vào `public/engine/` để tự host; file `.js`/`.wasm` ở đó bị gitignore. Cấu hình: Threads = min(số nhân - 1, 4), Hash 32 MB, Use NNUE = false. Trình duyệt thiếu SIMD hoặc cross-origin isolation thì báo lỗi và gợi ý cấp 4 (không treo). Repo phát hành theo GPL-3.0, có dòng ghi công Fairy-Stockfish ở chân trang.

### Bước 5: Hoàn thiện
- Chọn cấp độ, chọn màu quân, đồng hồ (tuỳ chọn), lịch sử nước đi, animation di chuyển quân, responsive trên điện thoại.
- Script `npm run match` (tuỳ chọn): cho minimax đấu với Fairy-Stockfish ở các mức skill để đo sức mạnh.

## Cách làm việc
- Làm **từng bước một**, xong bước nào thì dừng lại tóm tắt và chờ mình xác nhận rồi mới sang bước tiếp.
- Ưu tiên đúng luật trước, tối ưu tốc độ sau.
- Commit nhỏ, mỗi commit một việc.
