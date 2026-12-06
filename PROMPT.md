Đọc CLAUDE.md để nắm project. Khung project đã có sẵn: Vue 3 + TS + Vite, `core/types.ts`, `core/fen.ts` (đã có test), bàn cờ SVG hiển thị được, interface `Engine` và cấu hình cấp độ.

Việc đầu tiên:
1. Chạy `npm install`, rồi `npm run test:run` và `npm run typecheck` để chắc khung đang chạy ổn. Lỗi gì thì sửa luôn.
2. Làm **Bước 1** trong CLAUDE.md: hiện thực `src/core/rules.ts` và viết `src/core/rules.test.ts`, gồm test perft (44 / 1920 / 79666) và test riêng cho từng luật dễ sai.

Xong Bước 1 thì dừng lại, tóm tắt đã làm gì và kết quả test, chờ mình xác nhận rồi mới sang Bước 2.
