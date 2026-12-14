"""
Huấn luyện (Fine-tune) LLM bằng QLoRA 4-bit trên GPU NVIDIA (8GB - 24GB+ VRAM).
Sử dụng dữ liệu messages từ ai-training/dataset/train_chat.jsonl.

Ví dụ chạy trên GPU 8GB - 12GB VRAM:
    python ai-training/train_lora.py --model Qwen/Qwen2.5-3B-Instruct --epochs 3

Ví dụ chạy trên GPU 16GB - 24GB+ VRAM:
    python ai-training/train_lora.py --model Qwen/Qwen2.5-7B-Instruct --epochs 3 --batch-size 2
"""

import argparse
from pathlib import Path

import torch
from datasets import load_dataset
from peft import LoraConfig
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
from trl import SFTConfig, SFTTrainer


def parse_args() -> argparse.Namespace:
    base_dir = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description="Fine-tune LoRA cho TimViec Chatbot")
    parser.add_argument(
        "--model",
        type=str,
        default="Qwen/Qwen2.5-3B-Instruct",
        help="Model gốc trên Hugging Face (VD: Qwen/Qwen2.5-3B-Instruct hoặc Qwen/Qwen2.5-7B-Instruct)",
    )
    parser.add_argument(
        "--train-file",
        type=Path,
        default=base_dir / "dataset" / "train_chat.jsonl",
        help="Đường dẫn file train JSONL",
    )
    parser.add_argument(
        "--val-file",
        type=Path,
        default=base_dir / "dataset" / "val_chat.jsonl",
        help="Đường dẫn file validation JSONL",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=base_dir / "outputs" / "lora-v2",
        help="Thư mục lưu LoRA adapter sau khi train",
    )
    parser.add_argument("--epochs", type=int, default=3)
    parser.add_argument("--batch-size", type=int, default=1)
    parser.add_argument("--grad-accum", type=int, default=8)
    parser.add_argument("--lr", type=float, default=2e-4)
    parser.add_argument("--max-seq-len", type=int, default=1536)
    parser.add_argument("--lora-r", type=int, default=16)
    parser.add_argument("--lora-alpha", type=int, default=32)
    parser.add_argument("--no-4bit", action="store_true", help="Tắt lượng tử hóa 4-bit (dùng khi VRAM dư giả)")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    if not torch.cuda.is_available():
        raise RuntimeError(
            "Không phát hiện GPU CUDA! Hãy cài PyTorch hỗ trợ CUDA hoặc dùng script fine-tune qua API."
        )

    print(f"GPU phát hiện: {torch.cuda.get_device_name(0)}")
    print(f"Đang tải model gốc: {args.model}")

    tokenizer = AutoTokenizer.from_pretrained(args.model, trust_remote_code=True)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    use_bf16 = torch.cuda.get_device_capability()[0] >= 8
    compute_dtype = torch.bfloat16 if use_bf16 else torch.float16

    bnb_config = None
    if not args.no_4bit:
        bnb_config = BitsAndBytesConfig(
            load_in_4bit=True,
            bnb_4bit_quant_type="nf4",
            bnb_4bit_use_double_quant=True,
            bnb_4bit_compute_dtype=compute_dtype,
        )

    model = AutoModelForCausalLM.from_pretrained(
        args.model,
        quantization_config=bnb_config,
        device_map="auto",
        torch_dtype=compute_dtype,
        trust_remote_code=True,
    )
    model.config.use_cache = False

    data_files = {"train": str(args.train_file)}
    if args.val_file.exists():
        data_files["validation"] = str(args.val_file)

    dataset = load_dataset("json", data_files=data_files)

    def format_messages(example: dict) -> dict:
        text = tokenizer.apply_chat_template(
            example["messages"],
            tokenize=False,
            add_generation_prompt=False,
        )
        return {"text": text}

    dataset = dataset.map(format_messages, remove_columns=dataset["train"].column_names)

    lora_config = LoraConfig(
        r=args.lora_r,
        lora_alpha=args.lora_alpha,
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
        target_modules=[
            "q_proj",
            "k_proj",
            "v_proj",
            "o_proj",
            "gate_proj",
            "up_proj",
            "down_proj",
        ],
    )

    args.output_dir.mkdir(parents=True, exist_ok=True)
    sft_config = SFTConfig(
        output_dir=str(args.output_dir),
        num_train_epochs=args.epochs,
        per_device_train_batch_size=args.batch_size,
        gradient_accumulation_steps=args.grad_accum,
        learning_rate=args.lr,
        lr_scheduler_type="cosine",
        warmup_steps=0.08,
        logging_steps=5,
        save_strategy="epoch",
        eval_strategy="epoch" if "validation" in dataset else "no",
        fp16=not use_bf16,
        bf16=use_bf16,
        optim="paged_adamw_8bit" if not args.no_4bit else "adamw_torch",
        max_length=args.max_seq_len,
        dataset_text_field="text",
        report_to="none",
    )

    trainer = SFTTrainer(
        model=model,
        processing_class=tokenizer,
        args=sft_config,
        train_dataset=dataset["train"],
        eval_dataset=dataset.get("validation"),
        peft_config=lora_config,
    )

    print("Bắt đầu huấn luyện LoRA...")
    trainer.train()

    trainer.model.save_pretrained(str(args.output_dir))
    tokenizer.save_pretrained(str(args.output_dir))
    print(f"Hoàn tất! Đã lưu LoRA adapter tại: {args.output_dir}")


if __name__ == "__main__":
    main()
