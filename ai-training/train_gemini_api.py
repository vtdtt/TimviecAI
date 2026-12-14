"""
Fine-tune Gemini (Supervised Fine-tuning) qua Google GenAI SDK (Vertex AI).
Lưu ý:
- Google GenAI Supervised Tuning cho Gemini 2.5 dùng Vertex AI + Google Cloud Storage (gs://...).
- File dataset đã được xuất sẵn đúng chuẩn Gemini tại: ai-training/dataset/train_gemini.jsonl

Yêu cầu:
    pip install google-genai
    Đã upload train_gemini.jsonl lên GCS bucket (VD: gs://my-bucket/timviec/train_gemini.jsonl)
    và xác thực ADC (`gcloud auth application-default login`).

Ví dụ:
    python ai-training/train_gemini_api.py ^
        --project YOUR_GCP_PROJECT ^
        --location us-central1 ^
        --gcs-train-uri gs://YOUR_BUCKET/timviec/train_gemini.jsonl
"""

import argparse
import time

from google import genai
from google.genai import types


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Supervised Fine-tuning Gemini qua Vertex AI")
    parser.add_argument("--project", type=str, required=True, help="Google Cloud Project ID")
    parser.add_argument("--location", type=str, default="us-central1")
    parser.add_argument("--base-model", type=str, default="gemini-2.5-flash")
    parser.add_argument("--gcs-train-uri", type=str, required=True, help="Đường dẫn gs://.../train_gemini.jsonl")
    parser.add_argument("--display-name", type=str, default="timviec-career-advisor")
    parser.add_argument("--epochs", type=int, default=3)
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    client = genai.Client(vertexai=True, project=args.project, location=args.location)

    print(f"Đang gửi job fine-tune {args.base_model} từ {args.gcs_train_uri}...")
    tuning_job = client.tunings.tune(
        base_model=args.base_model,
        training_dataset=types.TuningDataset(gcs_uri=args.gcs_train_uri),
        config=types.CreateTuningJobConfig(
            tuned_model_display_name=args.display_name,
            epoch_count=args.epochs,
        ),
    )

    print(f"Đã tạo Tuning Job: {tuning_job.name}")
    while not tuning_job.has_ended:
        print(f"[{time.strftime('%H:%M:%S')}] Trạng thái: {tuning_job.state}")
        time.sleep(30)
        tuning_job = client.tunings.get(name=tuning_job.name)

    print(f"Kết quả cuối: {tuning_job.state}")
    if getattr(tuning_job, "tuned_model", None):
        print(f"Tuned Model Endpoint: {tuning_job.tuned_model.endpoint}")


if __name__ == "__main__":
    main()
