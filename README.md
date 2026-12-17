# Gem Sorting (HTML)

Bản HTML5 của mini-game xoay bàn ghép hạt. Chạy tĩnh, không cần build: mở `index.html` qua một web server bất kỳ.

- 200 màn đầu (dữ liệu trong `levels.js`, sinh bởi `tools/gen_levels.py` từ `_orig_config/`).
- Ngôn ngữ: English (US) mặc định, Tiếng Việt trong Settings.
- **Tool tạo level từ ảnh** (giữ độ khó của màn mẫu): [`tool/`](tool/) — hướng dẫn trong [tool/README.md](tool/README.md).
- Gói level cộng đồng: [`packs/`](packs/) — chơi bằng `index.html?pack=packs/<tên>.json`.

```bash
python3 -m http.server 8777
```
