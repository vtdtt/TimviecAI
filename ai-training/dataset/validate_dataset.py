"""
Kiểm tra tính hợp lệ của file JSONL trước khi gửi đi train LoRA hoặc OpenAI/Gemini Fine-tuning.
"""

import json
import sys
from pathlib import Path


def validate_chat_jsonl(path: Path) -> None:
    if not path.exists():
        raise FileNotFoundError(f"Không tìm thấy file: {path}")

    lines = [l.strip() for l in path.read_text(encoding="utf-8").splitlines() if l.strip()]
    total_chars = 0
    seen_user_prompts = set()
    duplicates = 0

    for idx, line in enumerate(lines, start=1):
        obj = json.loads(line)
        msgs = obj.get("messages")
        if not isinstance(msgs, list) or len(msgs) < 2:
            raise ValueError(f"Dòng {idx}: 'messages' phải là danh sách có ít nhất 2 lượt.")

        roles = [m.get("role") for m in msgs]
        if "user" not in roles or "assistant" not in roles:
            raise ValueError(f"Dòng {idx}: thiếu role 'user' hoặc 'assistant'.")

        for m in msgs:
            if not isinstance(m.get("content"), str) or not m["content"].strip():
                raise ValueError(f"Dòng {idx}: nội dung tin nhắn rỗng ở role '{m.get('role')}'.")
            total_chars += len(m["content"])

        user_key = "||".join(m["content"].strip() for m in msgs if m["role"] == "user")
        if user_key in seen_user_prompts:
            duplicates += 1
        seen_user_prompts.add(user_key)

    approx_tokens = total_chars // 3  # Ước lượng thô cho tiếng Việt
    print(f"[OK] {path.name}: {len(lines)} mẫu hợp lệ | ~{approx_tokens:,} tokens | Trùng prompt: {duplicates}")


if __name__ == "__main__":
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent / "train_chat.jsonl"
    validate_chat_jsonl(target)


def check_consistency() -> list[str]:
    """Dataset, luật và bộ test phải khớp nhau. Trả về danh sách lỗi."""
    here = Path(__file__).resolve().parent
    sys.path[:0] = [str(here), str(here.parents[1] / "backend")]
    from assistant import Assistant
    from sources import RULEBOOK, load_entries

    bot, errors, seen = Assistant(), [], {}
    for e in load_entries():
        for q in e["q"]:
            if seen.setdefault(q.lower(), e["id"]) != e["id"]:
                errors.append(f"câu hỏi trùng ở hai mục: {q}")
            got = bot.answer([{"role": "user", "content": q}])
            if e["category"] == "ngoai_pham_vi" and got["text"] != RULEBOOK["replies"]["out_of_scope"]:
                errors.append(f"[{e['id']}] phải từ chối: {q!r} -> {got['source']}")
            elif e["fixed"] and e["category"] != "ngoai_pham_vi" and got["text"] != e["a"]:
                errors.append(f"[{e['id']}] sai câu trả lời theo luật: {q!r} -> {got['source']}")
            elif not e["fixed"] and got["source"] in ("scope", "rule"):
                errors.append(f"[{e['id']}] câu đúng chủ đề bị chặn: {q!r}")

    train = set()
    for line in (here / "train_chat.jsonl").read_text(encoding="utf-8").splitlines():
        train.update(m["content"].strip().lower() for m in json.loads(line)["messages"] if m["role"] == "user")
    for test in here.glob("test_*.jsonl"):
        for line in test.read_text(encoding="utf-8").splitlines():
            row = json.loads(line)
            if test.name == "test_mu.jsonl" and row["q"].strip().lower() in train:
                errors.append(f"câu trong {test.name} bị lẫn vào train: {row['q']}")
    return errors


if __name__ == "__main__":
    problems = check_consistency()
    print("\n".join(problems) or "[OK] dataset, luật và bộ test khớp nhau")
    sys.exit(1 if problems else 0)
