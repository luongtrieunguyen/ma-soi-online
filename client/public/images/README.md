# Thư mục tài nguyên hình ảnh (Static Assets)

Mặc định giao diện dùng bộ **Icon theo phe** để nhẹ và không lỗi 404.

## Cách gắn ảnh riêng cho từng lá bài Role
1. Chép ảnh vuông (PNG/JPG/WebP) vào `client/public/images/roles/` với tên `<roleId>.png` (ví dụ: `werewolf.png`, `seer.png`, `witch.png`, `villager.png`...).
2. Mở file role tương ứng trong `shared/data/roles/` (`villager.ts`, `werewolf.ts`, `solo.ts`, `thirdParty.ts`) và thêm `useCustomImage: true` vào role đó (hoặc đổi `imagePath` nếu bạn dùng đuôi `.jpg`/`.webp` hay URL ngoài).
3. Chạy lại `npm run build` (hoặc push lên GitHub để Render build lại).

- `roles/`: Ảnh lá bài từng nhân vật.
- `avatars/`: Ảnh đại diện tùy biến cho người chơi.
- `ui/`: Ảnh nền sảnh, biểu tượng Ngày/Đêm, logo webgame.
