"""
Đọc các file chủ đề trong sources/*.md (nguồn duy nhất của phần hỏi đáp).
Định dạng mỗi mục:   ## mã_mục  /  - các cách hỏi  /  > câu trả lời  (hoặc > @mã_luật_trong_rules.json)
"""
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
RULEBOOK = json.loads((HERE.parents[1] / "backend" / "rules.json").read_text(encoding="utf-8"))
FIXED = {r["id"]: r["reply"] for r in RULEBOOK["safety"]} | RULEBOOK["replies"]


def load_entries() -> list[dict]:
    entries = []
    for path in sorted((HERE / "sources").glob("*.md")):
        for block in re.split(r"(?m)^## ", path.read_text(encoding="utf-8"))[1:]:
            lines = block.strip().splitlines()
            questions = [l[2:].strip() for l in lines if l.startswith("- ")]
            answer = "\n".join(l[2:] if l.startswith("> ") else "" for l in lines if l.startswith(">")).strip()
            ref = answer[1:] if answer.startswith("@") else None
            entries.append({"id": lines[0].strip(), "category": path.stem, "q": questions,
                            "a": FIXED[ref] if ref else answer, "fixed": ref})
    ids = [e["id"] for e in entries]
    assert len(ids) == len(set(ids)), "mã mục bị trùng"
    assert all(e["q"] and e["a"] for e in entries), "có mục thiếu câu hỏi hoặc câu trả lời"
    return entries


def write_faq() -> int:
    """faq.json của server = các mục không phải câu trả lời cố định theo luật."""
    faq = [{"id": e["id"], "q": e["q"], "a": e["a"]} for e in load_entries() if not e["fixed"]]
    body = ",\n".join(json.dumps(e, ensure_ascii=False) for e in faq)
    (HERE.parents[1] / "backend" / "faq.json").write_text(f"[\n{body}\n]\n", encoding="utf-8")
    return len(faq)
