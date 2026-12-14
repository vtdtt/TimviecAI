# Hướng dẫn đưa web & server TimViec lên Public chạy 24/7

Dự án hỗ trợ **2 cách deploy 24/7** không cần bật máy cá nhân:
- **Cách 1 (Khuyên dùng cho đầy đủ Trợ lý lai + LinkedIn Jobs): Render / Railway / Docker** — chạy nguyên server Python FastAPI (`backend/server.py`, đầy đủ 4 tầng lọc + FAQ + LinkedIn + model `gemini-4-hydrogen` / `gpt-6.3-astra`).
- **Cách 2 (Serverless miễn phí, cực nhanh): Cloudflare Pages hoặc Netlify** — chạy web tĩnh + Serverless `/api/jobs` (LinkedIn) & `/api/chat` (Gemini / OpenAI).

---

## Cách 1: Deploy Server Python FastAPI 24/7 lên Render (hoặc Railway / Docker)

Dự án đã có sẵn `requirements.txt`, `render.yaml` và `Dockerfile`.

### 1A. Deploy lên Render.com (miễn phí, tự chạy từ GitHub)
1. Đưa thư mục dự án `topcv-ai-career` lên 1 repo GitHub của bạn.
2. Đăng nhập [https://render.com](https://render.com) -> **New +** -> **Blueprint** (hoặc **Web Service**) -> chọn repo GitHub vừa tạo.
   - Nếu chọn **Web Service** thủ công:
     - **Build Command:** `pip install -r requirements.txt`
     - **Start Command:** `uvicorn backend.server:app --host 0.0.0.0 --port $PORT`
     - **Health Check Path:** `/health`
3. Trong mục **Environment Variables**, thêm:
   - `MODEL_MODE` = `gemini` (hoặc `openai`)
   - `GEMINI_API_KEY` = API key Gemini của bạn (mặc định dùng `gemini-4-hydrogen`; hoặc `GEMINI_MODEL` = `gemini-4-carbon`)
   - Nếu dùng OpenAI: `MODEL_MODE` = `openai`, `OPENAI_API_KEY` = key của bạn (mặc định `gpt-6.3-astra`)
   - *(Tùy chọn LinkedIn API ổn định trên cloud)*: `RAPIDAPI_KEY` = key RapidAPI của bạn, `LINKEDIN_PROVIDER` = `jsearch` (nếu không đặt sẽ tự gọi LinkedIn Public Guest API và fallback mượt khi bị giới hạn).
4. Bấm **Deploy** -> nhận link public `https://<ten-app>.onrender.com` chạy 24/7!

*(Lưu ý: gói Free của Render sẽ sleep sau 15 phút không có truy cập và tự bật lại khi có người vào; nếu cần phản hồi tức thì không sleep 24/7 có thể dùng gói Starter hoặc Railway / VPS chạy `Dockerfile`.)*

### 1B. Chạy bằng Docker trên VPS / Cloud Run / Fly.io
```bash
docker build -t timviec-ai .
docker run -d -p 8000:8000 --restart unless-stopped \
  -e MODEL_MODE=gemini \
  -e GEMINI_API_KEY="YOUR_KEY" \
  timviec-ai
```

---

## Cách 2: Đưa lên Cloudflare Pages (Serverless 24/7, không sleep)

Yêu cầu máy (hoặc GitHub Actions) có Node.js:

1. Mở terminal trong thư mục dự án `topcv-ai-career`:
   ```powershell
   npx wrangler pages deploy public --project-name=topcv-ai-career
   ```
   *(Lần đầu trình duyệt mở ra để bấm Authorize Cloudflare; nếu deploy qua GitHub -> Cloudflare Pages Dashboard, chọn **Build output directory:** `public`, không cần build command.)*
2. Vào **Cloudflare Dashboard -> Workers & Pages -> `topcv-ai-career` -> Settings -> Variables and Secrets**, thêm:
   - Nếu dùng Gemini: `GEMINI_API_KEY` = key của bạn (tùy chọn `AI_MODEL` = `gemini-4-hydrogen` hoặc `gemini-4-carbon`).
   - Nếu dùng OpenAI: `OPENAI_API_KEY` = key của bạn (tùy chọn `AI_MODEL` = `gpt-6.3-astra`).
   - *(Tùy chọn LinkedIn API)*: `RAPIDAPI_KEY` + `LINKEDIN_PROVIDER` = `jsearch`.
3. Deploy lại 1 lần nữa để nhận biến môi trường mới -> web + `/api/jobs` + `/api/chat` chạy 24/7 tại `https://<ten-du-an>.pages.dev`.

---

## Cách 3: Đưa lên Netlify (Serverless 24/7)

File `netlify.toml` đã cấu hình sẵn `publish = "public"` và redirect `/api/chat`, `/api/jobs`:
1. Kết nối repo GitHub với Netlify hoặc dùng CLI:
   ```powershell
   npx netlify-cli login
   npx netlify-cli deploy --prod
   ```
2. Vào **Netlify Dashboard -> Site configuration -> Environment variables**, thêm `GEMINI_API_KEY` (hoặc `OPENAI_API_KEY` + `AI_MODEL`) và tùy chọn `RAPIDAPI_KEY`, rồi redeploy.

---

## Lưu ý bảo mật khi mở công khai

- `/api/chat` giới hạn 15 lượt/phút mỗi IP và kiểm tra luật + phạm vi tìm việc trước khi gọi model. Hãy đặt **hạn mức chi tiêu (spending limit)** cho API key của bạn.
- Không đẩy API key thật lên GitHub (chỉ nhập trong Environment Variables / Secrets của Render, Cloudflare hoặc Netlify).
