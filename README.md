# Bida

Game bida 3D chạy trên web, chơi được trên điện thoại và máy tính. Web tĩnh, không cần build.

## Chạy
`python -m http.server 8123` rồi mở http://127.0.0.1:8123. Kiểm tra vật lý và luật: `node test.mjs`.

## Chế độ
8 bi, 9 bi, 15 bi tính điểm, 3 băng, libre, đua giờ. Vào quán chọn bàn, bàn riêng qua link (2 đến 4 người), đấu với máy (3 mức), chung máy 1-1 hoặc 2-2.

Cách ngắm: mặc định không có đường kẻ, bật được ở menu. Bàn riêng thì cả phòng theo lựa chọn của chủ phòng. Trong quán không ai có đường kẻ.

## File
- `engine.js`: vật lý, luật, máy tự đánh. Chỉnh cảm giác bàn ở hằng số `T`.
- `room.js`: bàn, bi, cơ, ánh sáng, phòng.
- `game.js`: luồng ván, điều khiển, camera, tiếng, đồng bộ. `ai.js`: máy chọn cú đánh, chạy ở luồng riêng.
- `net.js`: nối các máy trong một bàn. `hall.js`: quán 12 bàn, ai đang ngồi bàn nào.
- `img/`: ảnh phòng, gỗ, nỉ. `vendor/`: Three.js 0.170.0, PeerJS 1.5.4.

## Online
WebRTC, mọi người nối thẳng tới máy chủ phòng, không có máy chủ riêng. Máy chủ công cộng của PeerJS chỉ giúp các máy tìm thấy nhau.
- Chủ phòng tắt trang thì phòng mất. Người khác rớt thì vào lại được.
- Chưa có máy chủ TURN nên một số mạng 4G hoặc mạng công ty có thể không nối được.
- Máy người đánh tự tính kết quả, nên chưa chống gian lận. Muốn có xếp hạng thì máy chủ phải tính lại từng cú bằng `engine.js`.

## Quán
12 bàn cố định, khai ở `TABLES` trong `hall.js`. Ai ngồi vào bàn trống trước thì máy người đó làm chủ bàn, đủ người là ván tự chạy.
- Danh sách bàn đi qua hai máy chủ MQTT công cộng (EMQX, HiveMQ), chỉ mang số bàn và biệt danh. Ai cũng đọc được nên đừng đặt tên thật.
- Chủ bàn báo 5 giây một lần, quá 16 giây không báo thì bàn coi như trống.
- Chủ bàn rớt mạng thì PeerJS còn giữ mã bàn một lúc, người ngồi sau tự chuyển sang mã phụ (`codeOf`, tối đa 3).
- Máy chủ công cộng không cam kết luôn chạy. Đông người thì đổi `URLS` sang máy chủ riêng.

## Nguồn
Ảnh phòng "Music Hall 02" và vật liệu "Rosewood Veneer 1", "Poly Wool Herringbone" của Poly Haven, giấy phép CC0. Three.js và PeerJS giấy phép MIT.

## Nguồn tiếng

Thu từ bàn bida thật, đều CC0, lấy ở Freesound rồi cắt ngắn: cơ (ChloePieterse 763603), bi chạm bi (Za-Games 539854, Hankof 655629), băng (mccarthy 42364), rơi lỗ (Yarmonics 441857). Tiếng bi lăn tạo bằng code.
