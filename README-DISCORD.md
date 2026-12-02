# Bot Discord

Bot Discord chạy ngay trong server của bạn, dùng chung bộ game với bot Messenger (nối từ, bầu cua, tài xỉu, đuổi hình bắt chữ, ma sói...) và có thêm **chào thành viên mới**.

Không cần cài thêm thư viện: bot nói chuyện với Discord bằng Gateway (WebSocket) và REST có sẵn trong Node 22 trở lên.

## Tạo bot và đưa lên web

1. Vào <https://discord.com/developers/applications>, tạo **New Application**.
2. Mục **Bot** > **Reset Token**, sao chép token.
3. Cũng ở mục **Bot**, kéo xuống **Privileged Gateway Intents** và bật:
   - **Message Content Intent**: để bot đọc lệnh trong server.
   - **Server Members Intent**: để bot chào thành viên mới.
4. Trên web panel, mở tab **Discord** > **+ Thêm bot** > dán token > **Lưu token**.
5. Bấm **Mời bot vào server** (link chỉ xin quyền xem kênh, gửi tin, nhúng link, đọc lịch sử) rồi bấm **Bật**.

Chưa bật intent đặc quyền thì bot vẫn chạy ở chế độ thu hẹp và ghi cảnh báo rõ vào **Nhật ký** (thiếu Message Content thì không đọc được lệnh, thiếu Server Members thì không chào được).

## Chào thành viên mới

Ở tab Discord, mục **Chào thành viên mới**: bật, chọn kênh (tên hoặc ID; để trống = kênh hệ thống của server) và nội dung. Lưu xong có hiệu lực ngay, không cần tắt bật bot.

Nội dung hỗ trợ: `{user}` (nhắc tên người mới), `{name}`, `{server}`, `{count}`, `{prefix}`. Để trống thì dùng câu mặc định.

Quản trị viên mỗi server chỉnh riêng bằng lệnh trong Discord (cần quyền Quản lý máy chủ hoặc Quản trị viên):

| Lệnh | Tác dụng |
| --- | --- |
| `!welcome` | xem cài đặt hiện tại |
| `!welcome bat` / `!welcome tat` | bật / tắt cho server này |
| `!welcome kenh` | dùng kênh đang gõ để chào |
| `!welcome noidung <văn bản>` | đổi nội dung (bỏ trống = về mặc định) |
| `!welcome thu` | gửi thử |

Cài đặt riêng của server ghi đè lên cài đặt mặc định của bot đặt trên web.

## Quản trị

- Mục Discord **mặc định đang ẩn** với người dùng thường. Admin vào **Quản trị > Ẩn mục**, bấm **Hiện lại** ở dòng Discord khi muốn mở. Admin luôn dùng được.
- Hiện chưa tính phí theo bot như Facebook / Zalo. Giới hạn mỗi tài khoản là 2 bot (đổi bằng biến môi trường `MAX_DISCORD_PER_USER`), tối đa 5 bot Discord chạy cùng lúc (`MAX_DISCORD`).
- Một token không chạy được ở hai bot cùng lúc.
- Admin khoá / dừng bot Discord của người dùng ở **Quản trị > Tài khoản > Bot & hạn**.
- Token lưu mã hoá như cookie của bot khác và không bao giờ trả lại cho giao diện.
- Bot Discord bỏ qua tin của bot khác và chặn `@everyone` / `@here` trong mọi tin bot gửi.

## Kỹ thuật

| Phần | File |
| --- | --- |
| Kết nối Gateway + REST | `src/adapters/discord.js` |
| Quản lý bot (bật / tắt / nhật ký / chào) | `src/bot/discordManager.js` |
| Lời chào | `src/core/welcome.js`, `src/commands/welcome.js` |
| Lưu trữ + API | `server/discordBots.js`, `server/discordRoutes.js` (`/api/discord`) |
| Giao diện | tab Discord trong `public/dashboard.html`, `public/bots.js` |

Lệnh có `platforms: ["discord"]` (như `!welcome`) chỉ nạp cho bot Discord, bot Messenger không thấy.
