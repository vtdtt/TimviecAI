"""
Fine-tune model qua OpenAI API từ file train_chat.jsonl.
Yêu cầu:
    pip install openai
    Đặt biến môi trường OPENAI_API_KEY (hoặc truyền --api-key)

Ví dụ:
    python ai-training/train_openai_api.py --model gpt-4o-mini-2024-07-18 --epochs 3
"""

import argparse
import os
import time
from pathlib import Path

from openai import OpenAI


def parse_args() -> argparse.Namespace:
    base_dir = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description="Fine-tune OpenAI model cho TimViec")
    parser.add_argument("--api-key", type=str, default=os.getenv("OPENAI_API_KEY", ""))
    parser.add_argument("--model", type=str, default="gpt-4o-mini-2024-07-18")
    parser.add_argument("--train-file", type=Path, default=base_dir / "dataset" / "train_chat.jsonl")
    parser.add_argument("--val-file", type=Path, default=base_dir / "dataset" / "val_chat.jsonl")
    parser.add_argument("--epochs", type=int, default=3)
    parser.add_argument("--suffix", type=str, default="timviec-career")
    parser.add_argument("--no-wait", action="store_true", help="Không chờ job chạy xong")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    if not args.api_key:
        raise ValueError("Thiếu OPENAI_API_KEY. Hãy export biến môi trường hoặc truyền --api-key.")

    client = OpenAI(api_key=args.api_key)

    print(f"Đang tải lên file train: {args.train_file}")
    with args.train_file.open("rb") as f:
        train_upload = client.files.create(file=f, purpose="fine-tune")

    val_file_id = None
    if args.val_file.exists():
        print(f"Đang tải lên file validation: {args.val_file}")
        with args.val_file.open("rb") as f:
            val_upload = client.files.create(file=f, purpose="fine-tune")
            val_file_id = val_upload.id

    job_params = {
        "training_file": train_upload.id,
        "model": args.model,
        "suffix": args.suffix,
        "hyperparameters": {"n_epochs": args.epochs},
    }
    if val_file_id:
        job_params["validation_file"] = val_file_id

    job = client.fine_tuning.jobs.create(**job_params)
    print(f"Đã tạo Fine-tuning Job ID: {job.id} (status: {job.status})")

    if args.no_wait:
        print("Bạn có thể theo dõi tiến trình trên OpenAI Dashboard.")
        return

    while True:
        current = client.fine_tuning.jobs.retrieve(job.id)
        print(f"[{time.strftime('%H:%M:%S')}] Trạng thái: {current.status}")
        if current.status in ("succeeded", "failed", "cancelled"):
            if current.status == "succeeded":
                print(f"\nHoàn tất! Fine-tuned model ID: {current.fine_tuned_model}")
                print("Hãy dán ID này vào mục Cài đặt AI -> OpenAI API -> Model trên web TimViec.")
            else:
                print(f"\nJob kết thúc với trạng thái {current.status}: {current.error}")
            break
        time.sleep(20)


if __name__ == "__main__":
    main()
