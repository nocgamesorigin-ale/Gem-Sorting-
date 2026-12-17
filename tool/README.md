# Tool tạo level từ ảnh

Biến một bức ảnh bất kỳ thành màn chơi mới, **giữ độ khó của một màn có sẵn** (màn mẫu).

Mở: `tool/index.html` (qua web server, hoặc trang GitHub Pages của repo: `…/tool/`).

## Cách dùng (1 phút)
1. **Chọn màn mẫu** — màn có độ khó bạn muốn (xem bảng thông số bên trái).
   - *Một màn cho mọi ảnh*: tất cả ảnh dùng chung một mẫu.
   - *Lần lượt*: ảnh 1 → màn X, ảnh 2 → màn X+1, … (thay tranh hàng loạt cho cả chuỗi màn).
   - *Tự khớp theo tỉ lệ ảnh*: tự chọn mẫu có khung gần với ảnh nhất.
2. **Thả ảnh vào** (nhiều ảnh cùng lúc, hoặc Ctrl/⌘+V).
3. Xem cột **"Giống mẫu %"** và bảng so sánh. Xanh = sát mẫu, vàng/đỏ = lệch.
   - `🎲 Xáo lại`: xáo hạt kiểu khác (vẫn cùng độ khó).
   - `▶ Chơi thử`: mở game với đúng màn đó (không ảnh hưởng tiến trình chơi thật).
4. **⬇ Xuất gói (.json)** → gửi file hoặc đưa vào thư mục `packs/` của repo.

## Độ khó được giữ thế nào
Đo trên 200 màn gốc, độ khó do các thứ sau quyết định — tool chép hoặc khớp lại tất cả:

| Thông số | Cách giữ |
|---|---|
| Số ô / hình dạng tranh | *Theo màn mẫu*: đúng từng ô. *Theo ảnh*: co giãn lưới để số ô ≈ mẫu |
| Số màu | k-means trên ảnh, đúng số màu của mẫu (nếu ảnh đủ màu) |
| Tỉ lệ hạt sai chỗ | Khớp mẫu (thường 100%) |
| Số cụm cần gom & cỡ cụm | Luật game: chạm 1 ô → gom loang 8 hướng các hạt cùng màu sai chỗ. Tool dò kích thước mảng xáo cho đến khi cỡ cụm trung bình khớp mẫu |
| Thời gian, số bàn xoay, số hạt gom tối đa, mức Khó | Chép từ mẫu (thời gian chỉnh theo số ô nếu số ô đổi) |
| Vật cản: dấu hỏi, băng, gỗ, ghép mảnh | Chép đúng vị trí; ghép mảnh thì mỗi mảnh tự cân bằng màu như game gốc |

### Kiểu xáo hạt giống game gốc
Đọc từ 200 màn gốc: lớp hạt là **chính bức tranh được tô lại màu theo vùng**. Mỗi vùng liền màu nhận một màu hạt khác; vùng lớn bị cắt thẳng thành vài phần khác màu; các chi tiết nhỏ nằm cạnh nhau (viền, chấm) được gộp chung một màu hạt. Người chơi vẫn thấy hình nhưng sai màu. Tool làm y như vậy (tuỳ chọn *Kiểu xáo hạt → Giống game gốc*, mặc định).

Kiểm chứng: xáo lại 200 màn gốc bằng tool → cỡ cụm lệch gốc trung bình 6%, số cụm TB 30 (gốc 29). Bot chơi thật màn gốc #12: 112 lần chạm, dư 63,2s; màn tạo từ ảnh với mẫu #12: 111 lần chạm, dư 62,9s.

Mọi màn tạo ra luôn **giải được**: số hạt mỗi màu = số ô đích màu đó (và cân bằng trong từng mảnh ghép).

## Mẹo chọn ảnh
- Mảng màu rõ, ít chi tiết: icon, hoạt hình, pixel art, logo tự vẽ.
- Ảnh PNG nền trong suốt + *Hình dạng: theo ảnh* → tranh có viền đúng hình vật thể.
- Ảnh ít màu hơn mẫu → màn dễ hơn mẫu (tool sẽ cảnh báo). Tăng "Số màu" hoặc chọn mẫu ít màu hơn.
- Chỉ dùng ảnh bạn có quyền dùng (tự vẽ, tự chụp, hoặc giấy phép cho phép).

## Định dạng gói
```json
{ "format": "gemsort-pack", "version": 1, "name": "…",
  "levels": [ { "id": 1, "time": 120, "hard": 0, "sel": 12, "tbl": [4,3,20], "map": "…", "el": {…}, "name": "…", "src": {"tpl": 12, "seed": 123} } ] }
```
`map`: hàng cách `;`, ô cách `,`, `A_B` = ô đích màu A + hạt màu B (ColorID 1–47), `0` = không có ô, `×n` = lặp; hàng đầu tiên nằm **dưới cùng**.

Chơi một gói trong game: `index.html?pack=packs/ten-goi.json`.

## Dùng lõi bằng Node
`core.js` chạy được trong Node (không cần trình duyệt) — xem hàm `buildLevel(pix, tpl, opt, seed)`, với `pix = {w, h, data: RGBA}`.
