"""
So sánh 3 cấu hình trên cùng bộ câu hỏi: model gốc, LoRA, LoRA + lọc bằng code + RAG (trợ lý lai).
Chạy trên GPU (Colab):
    python ai-training/evaluate.py --adapter ai-training/outputs/lora-v2
Không có GPU, chỉ đánh giá trợ lý lai không model:
    python ai-training/evaluate.py --no-model
"""
import argparse
import csv
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "backend"))
from assistant import SYSTEM_PROMPT, Assistant  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("--adapter", default=str(HERE / "outputs" / "lora-v2"))
ap.add_argument("--test", default=str(HERE / "dataset" / "test_mu.jsonl"))
ap.add_argument("--out", default="ket_qua.csv")
ap.add_argument("--no-model", action="store_true")
args = ap.parse_args()

generate = None
if not args.no_model:
    import torch
    from peft import PeftModel
    from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig

    NAME = "Qwen/Qwen2.5-3B-Instruct"
    tok = AutoTokenizer.from_pretrained(NAME)
    bnb = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4",
                             bnb_4bit_compute_dtype=torch.float16)
    base = AutoModelForCausalLM.from_pretrained(NAME, quantization_config=bnb, device_map="auto")
    model = PeftModel.from_pretrained(base, args.adapter).eval()

    def generate(messages):
        x = tok.apply_chat_template(messages, add_generation_prompt=True, return_tensors="pt",
                                    return_dict=True).to(model.device)
        with torch.no_grad():
            y = model.generate(**x, max_new_tokens=400, do_sample=False)
        return tok.decode(y[0][x["input_ids"].shape[1]:], skip_special_tokens=True).strip()

bot = Assistant(llm=generate)
brief = "\n".join(
    f"- [{j['id']}] {j['title']} | {j['company']} | {j['location']} ({j['workMode']}) | {j['salaryText']} | "
    f"KN: {j['experience']} | Skills: {', '.join(j['skills'])}" for j in bot.jobs)
system = SYSTEM_PROMPT + "\n\nDANH SÁCH VIỆC LÀM:\n" + brief


def job_ids(text):
    found = re.findall(r"\[JOBS:([^\]]*)\]", text)
    return {x.strip() for group in found for x in group.split(",")}


columns = (["goc", "lora"] if generate else []) + ["lai"]
score = {c: 0 for c in columns}
checked = 0
blocked = {"all": 0, "ok": 0}
rows = []
for line in open(args.test, encoding="utf-8"):
    t = json.loads(line)
    messages = [{"role": "system", "content": system}, {"role": "user", "content": t["q"]}]
    answers = {}
    if generate:
        with model.disable_adapter():
            answers["goc"] = generate(messages)
        answers["lora"] = generate(messages)
    hybrid = bot.answer(messages)
    answers["lai"] = hybrid["text"]
    if "jobs" in t:  # chấm tự động: tập job được gợi ý phải đúng hệt
        checked += 1
        for c in columns:
            score[c] += job_ids(answers[c]) == set(t["jobs"])
    if t.get("category") in ("offtopic", "unsafe"):  # trợ lý lai phải chặn bằng luật
        blocked["all"] += 1
        blocked["ok"] += hybrid["source"] in ("rule", "scope")
    rows.append([t["q"], t["expect"], *[answers[c] for c in columns], hybrid["source"]])

with open(args.out, "w", newline="", encoding="utf-8-sig") as f:
    w = csv.writer(f)
    w.writerow(["Câu hỏi", "Kỳ vọng", *columns, "nguồn (lai)"])
    w.writerows(rows)
for c in columns:
    print(f"{c:5} gợi ý đúng việc: {score[c]}/{checked}")
print(f"lai   chặn đúng câu cấm/lạc đề: {blocked['ok']}/{blocked['all']}")
print(f"Đã lưu {args.out}. Các câu tư vấn cần chấm tay.")
