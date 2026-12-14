# TimViec – Trợ lý AI tư vấn việc làm & Đồng bộ LinkedIn

Web tìm việc tiếng Việt có trợ lý tư vấn nghề nghiệp. Thông tin việc làm được gọi trực tiếp từ **LinkedIn** (`/api/jobs`, qua LinkedIn Public Guest API hoặc RapidAPI JSearch / Fresh LinkedIn), tự động chuyển sang dữ liệu dự phòng (`public/data/jobs.js`) khi ngoại tuyến.

## Phần AI: trợ lý lai (`backend/assistant.py`)

Mỗi câu hỏi đi qua các tầng, tầng nào trả lời được thì dừng:

| Tầng | Việc làm | Vì sao không giao cho model |
|---|---|---|
| 1. Quy tắc | Chặn lừa đảo, giả giấy tờ, câu ngoài phạm vi | Phải đúng 100% |
| 2. FAQ (TF-IDF) | Câu hỏi quen thuộc: luật lao động, CV, phỏng vấn | Con số, quy định không được bịa |
| 3. Lọc bằng code | Gợi ý và tra thông tin việc theo nơi, kỹ năng, lương, năm kinh nghiệm | Model nhỏ lọc sai và bịa tin |
| 4. Model (LoRA / Ollama / Gemini) | Phần còn lại: phỏng vấn thử, viết thư, tư vấn mở | |

Mỗi câu trả lời có trường `source` (`rule`, `scope`, `faq`, `filter`, `llm`, `fallback`) để biết tầng nào xử lý.

Chatbot chỉ trả lời chủ đề tìm việc: xem [LUAT_CHATBOT.md](LUAT_CHATBOT.md). Bộ dữ liệu: [ai-training/dataset/DATASET.md](ai-training/dataset/DATASET.md).

## Cấu trúc

```
public/          web (index.html, js/, data/jobs.js)
backend/         server FastAPI, trợ lý lai, faq.json
ai-training/     dataset, train LoRA, đánh giá
functions/       API /api/chat cho Cloudflare
netlify/         API /api/chat cho Netlify
shared/          logic chung của hai API trên
tests/           kiểm thử
```

## Chạy trên máy (Windows, không cần GPU)

```powershell
pip install fastapi uvicorn httpx pydantic
uvicorn backend.server:app --port 8000
```

Mở `public/index.html`, bấm **Cài đặt AI**, chọn **Server AI tự host**, lưu.

Không chạy server vẫn dùng được: mở `public/index.html` là có **Chế độ Demo** (trả lời theo kịch bản, không phải AI).
## Chạy public (cần uvicorn và cloudflare)
---powershell 1
pip install fastapi uvicorn httpx pydantic
uvicorn backend.server:app --port 8000
---powershell 2
.\cloudflared.exe tunnel --url http://127.0.0.1:8000



## Thêm model cho tầng 4

Đặt biến môi trường trước khi chạy `uvicorn` (PowerShell):

| `MODEL_MODE` | Cần gì |
|---|---|
| `none` (mặc định) | Không cần gì. Câu ngoài tầng 1–3 sẽ dùng bộ Demo + FAQ của web |
| `gemini` | `$env:GEMINI_API_KEY="..."` (mặc định dùng model mới nhất `gemini-4-hydrogen`) |
| `openai` | `$env:OPENAI_API_KEY="..."` (mặc định dùng model mới nhất `gpt-6.3-astra`) |
| `ollama` | Cài Ollama, `ollama pull qwen2.5:3b` |
| `lora` | GPU đủ mạnh và adapter ở `ai-training/outputs/lora-v2` (hoặc `LORA_ADAPTER_PATH`) |

Tùy chọn nguồn LinkedIn cho `/api/jobs`:
- Mặc định dùng LinkedIn Guest Jobs API (không cần API key).
- Có thể đặt `$env:RAPIDAPI_KEY="..."` và `$env:LINKEDIN_PROVIDER="jsearch"` (hoặc `"fresh_linkedin"`) để lấy dữ liệu JSON qua RapidAPI.

```powershell
$env:MODEL_MODE="gemini"; $env:GEMINI_API_KEY="..."; uvicorn backend.server:app --port 8000
```

## Kiểm thử

```powershell
python -m unittest discover -s tests
node tests/test_proxy.mjs
```

Đánh giá và train: xem [ai-training/README.md](ai-training/README.md). Đưa web lên mạng: xem [DEPLOY.md](DEPLOY.md).

## Hạn chế

- Quy tắc và FAQ được chỉnh theo chính các câu hỏi thử, nên muốn đánh giá khách quan phải dùng câu hỏi mới do người khác đặt.
- FAQ so khớp theo từ, câu diễn đạt quá khác có thể không nhận ra.
- Nội dung luật lao động chỉ để tham khảo.
- CV và hồ sơ đã nộp chỉ lưu trên trình duyệt.
