# Hướng dẫn Train & Kết nối Model AI cho TimViec

Bộ công cụ này cho phép bạn tự **huấn luyện (fine-tune) AI tư vấn việc làm** theo 2 hướng — dùng trên **GPU NVIDIA cá nhân (LoRA)** hoặc qua **OpenAI / Gemini API** — rồi kết nối trực tiếp vào web (`public/index.html`).

## 1. Cài đặt môi trường Python

Khuyến nghị dùng Python 3.10+ (tạo virtualenv riêng). Nếu dùng GPU NVIDIA để train LoRA, hãy cài PyTorch bản CUDA trước (theo phiên bản CUDA trên máy bạn), sau đó cài các thư viện còn lại:

```bash
pip install -r ai-training/requirements.txt
```

## 2. Bộ dữ liệu

Mô tả và số lượng từng nhóm: [dataset/DATASET.md](dataset/DATASET.md). Luật chatbot: [../LUAT_CHATBOT.md](../LUAT_CHATBOT.md).

```bash
python ai-training/dataset/build_dataset.py
python ai-training/dataset/validate_dataset.py ai-training/dataset/train_chat.jsonl
```

Muốn thêm câu hỏi, sửa file chủ đề trong `dataset/sources/` rồi chạy lại hai lệnh trên.

## 3. Huấn luyện Model (Chọn 1 trong 3 cách)

### Cách A: Train LoRA trên GPU NVIDIA cá nhân
- GPU 8GB–12GB VRAM:
  ```bash
  python ai-training/train_lora.py --model Qwen/Qwen2.5-3B-Instruct --epochs 3
  ```
- GPU 16GB–24GB+ VRAM (hoặc dùng model tiếng Việt `Viet-Mistral/Vistral-7B-Chat`):
  ```bash
  python ai-training/train_lora.py --model Qwen/Qwen2.5-7B-Instruct --epochs 3 --batch-size 2
  ```
Adapter sau khi train nằm tại `ai-training/outputs/lora-v2`.

### Cách B: Fine-tune qua OpenAI API
```bash
set OPENAI_API_KEY=sk-...
python ai-training/train_openai_api.py --model gpt-4o-mini-2024-07-18 --epochs 3
```
Sau khi hoàn tất, lấy `fine_tuned_model` ID (dạng `ft:gpt-4o-mini-...`) dán vào mục **Cài đặt AI** trên web.

### Cách C: Fine-tune Gemini (Vertex AI)
Upload `ai-training/dataset/train_gemini.jsonl` lên Google Cloud Storage bucket rồi chạy:
```bash
python ai-training/train_gemini_api.py --project YOUR_GCP_PROJECT --gcs-train-uri gs://YOUR_BUCKET/train_gemini.jsonl
```

### Train trên Google Colab (khi GPU máy quá yếu)
Chọn runtime **T4 GPU**, tải thư mục `ai-training` lên rồi chạy:
```python
!pip install -q -U transformers trl peft datasets bitsandbytes accelerate
!python ai-training/train_lora.py --model Qwen/Qwen2.5-3B-Instruct --epochs 3
```
Tải adapter về trước khi phiên Colab đóng.

## 4. Đánh giá

So sánh ba cách trả lời: model gốc, model + LoRA, trợ lý lai.

```bash
python ai-training/evaluate.py --no-model              # chỉ trợ lý lai, chạy được trên máy không GPU
python ai-training/evaluate.py --adapter ai-training/outputs/lora-v2   # đủ 3 cột, chạy trên Colab (cần cả thư mục dự án)
```

Kết quả ghi vào `ket_qua.csv`. Gợi ý việc và việc chặn câu cấm, lạc đề được chấm tự động; câu tư vấn tự đọc và chấm Đạt / Một phần / Sai.

Bộ câu hỏi:
- `test_mu.jsonl` (60 câu): do một trợ lý AI khác viết khi chưa xem code. Lần đo đầu: gợi ý việc đúng **8/13**, chặn đúng **12/20**. Sau đó lỗi được sửa theo chính bộ này nên điểm hiện tại không còn khách quan.
- `test_dev.jsonl`, `test_moi.jsonl`: dùng khi phát triển.

Để báo cáo khách quan, hãy nhờ người khác đặt bộ câu mới (cùng định dạng, truyền bằng `--test`) và không sửa gì theo nó trước khi ghi kết quả.

## 5. Dùng trong web

Xem mục "Chạy trên máy" trong [../README.md](../README.md). Để dùng adapter: `MODEL_MODE=lora`.
