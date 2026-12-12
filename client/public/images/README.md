# Thư mục tài nguyên hình ảnh (Static Assets)

## Ảnh lá bài Role
- Mọi role đều có ảnh: role nào chưa có ảnh riêng (PNG) sẽ tự dùng ảnh **SVG mặc định** `roles/<roleId>.svg`
  (xem `withDefaultSvgImage` trong `shared/data/roles/index.ts`).
- Ảnh SVG được sinh bằng script `tools/gen_role_svgs.py` (nền màu theo phe + biểu tượng + huy hiệu).
  Thêm role mới → thêm dòng vào bảng `ROLES` trong script rồi chạy lại.

## Cách gắn ảnh riêng cho một Role (thay ảnh SVG)
1. Chép ảnh vuông (PNG/JPG/WebP, nên < 100KB) vào `client/public/images/roles/` với tên `<roleId>.png`.
2. Mở file role tương ứng trong `shared/data/roles/` và thêm `useCustomImage: true` vào role đó
   (đổi `imagePath` nếu dùng `.jpg`/`.webp` hay URL ngoài).
3. Chạy lại `npm run build` (hoặc push lên GitHub để Render build lại).
- Chỉ dùng ảnh tự vẽ / CC0 / tự tạo bằng AI — không lấy ảnh từ bộ bài thương mại.

## Âm thanh hiệu ứng (`client/public/sounds/`)
- `rooster.mp3` (trời sáng), `crickets.mp3` (tiếng ve lúc trời tối) — được tổng hợp bằng `tools/gen_sounds.py`.
- Muốn tiếng thật hơn: thay bằng file CC0 cùng tên (ví dụ từ pixabay.com/sound-effects).

- `roles/`: Ảnh lá bài từng nhân vật.
- `avatars/`: Ảnh đại diện tùy biến cho người chơi.
- `ui/`: Ảnh nền sảnh, biểu tượng Ngày/Đêm, logo webgame.
