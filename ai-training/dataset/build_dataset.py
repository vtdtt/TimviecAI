"""
Tạo bộ dữ liệu train từ 3 nguồn:
  1. sources/*.md              hỏi đáp theo chủ đề, câu phải từ chối (nguồn duy nhất, sửa ở đây)
  2. sources/hoi_thoai_mau.jsonl  hội thoại nhiều lượt viết tay
  3. public/data/jobs.js       mẫu về việc làm, đáp án tính trực tiếp từ dữ liệu
Kết quả: train_chat.jsonl, val_chat.jsonl, train_gemini.jsonl, DATASET.md, backend/faq.json
Chạy:  python ai-training/dataset/build_dataset.py
"""
import json
import random
import re
import unicodedata
from collections import Counter
from pathlib import Path

from sources import RULEBOOK, load_entries, write_faq

ROOT_DIR = Path(__file__).resolve().parents[2]
JOBS_JS_PATH = ROOT_DIR / "public" / "data" / "jobs.js"
OUT_DIR = Path(__file__).resolve().parent
SEED_PATH = OUT_DIR / "sources" / "hoi_thoai_mau.jsonl"
SYSTEM_PROMPT = (RULEBOOK["system_prompt"] + "\nQUY TẮC:\n"
                 + "\n".join(f"- {r}" for r in RULEBOOK["rules"]))


def load_jobs_from_js(path: Path) -> list[dict]:
    text = path.read_text(encoding="utf-8")
    match = re.search(r"window\.JOBS_DATA\s*=\s*(\[.*\])\s*;?\s*$", text, re.S)
    if not match:
        raise ValueError(f"Không tìm thấy window.JOBS_DATA trong {path}")
    # jobs.js là JavaScript (khoá không có ngoặc kép) nên thêm ngoặc trước khi đọc JSON
    return json.loads(re.sub(r"(?m)^(\s*)([A-Za-z_]\w*):", r'\1"\2":', match.group(1)))


def to_gemini_format(record: dict) -> dict:
    system_parts = []
    contents = []
    for msg in record["messages"]:
        if msg["role"] == "system":
            system_parts.append({"text": msg["content"]})
        elif msg["role"] == "user":
            contents.append({"role": "user", "parts": [{"text": msg["content"]}]})
        elif msg["role"] == "assistant":
            contents.append({"role": "model", "parts": [{"text": msg["content"]}]})

    out = {"contents": contents}
    if system_parts:
        out["systemInstruction"] = {"parts": system_parts}
    return out


def write_jsonl(path: Path, rows: list[dict]) -> None:
    with path.open("w", encoding="utf-8") as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")


def load_seed(path: Path) -> list[dict]:
    return [json.loads(l) for l in path.read_text(encoding="utf-8").splitlines() if l.strip()]


rng = random.Random(42)
JOBS = load_jobs_from_js(JOBS_JS_PATH)
BY_ID = {j["id"]: j for j in JOBS}
CONTEXT_SIZE = 6


def no_accent(text):
    text = text.replace("đ", "d").replace("Đ", "D")
    return "".join(c for c in unicodedata.normalize("NFD", text) if unicodedata.category(c) != "Mn")


def brief(j):
    return (f"- [{j['id']}] {j['title']} | {j['company']} | {j['location']} ({j['workMode']}) | "
            f"{j['salaryText']} | KN: {j['experience']} | Skills: {', '.join(j['skills'])}")


def system_with(must, exclude=()):
    others = [j for j in JOBS if j not in must and j not in exclude]
    jobs = list(must) + rng.sample(others, max(0, min(CONTEXT_SIZE - len(must), len(others))))
    rng.shuffle(jobs)
    return SYSTEM_PROMPT + "\n\nDANH SÁCH VIỆC LÀM:\n" + "\n".join(brief(j) for j in jobs)


def chat(system, *turns):
    msgs = [{"role": "system", "content": system}]
    for i, t in enumerate(turns):
        msgs.append({"role": "user" if i % 2 == 0 else "assistant", "content": t})
    return {"messages": msgs}


def vary(question):
    """Đổi cách gõ: giữ nguyên, không dấu, hoặc viết thường kiểu chat."""
    r = rng.random()
    if r < 0.15:
        return no_accent(question).lower()
    if r < 0.30:
        return question.lower().replace("không", "ko").replace("mình", "mk")
    return question


groups = {}  # key -> các mẫu cùng đáp án, giữ chung một tập để val không trùng train


def add(key, record):
    groups.setdefault(key, []).append(record)


def tags(jobs):
    return f"[JOBS:{','.join(j['id'] for j in jobs)}]"


def answer_search(label, hits):
    if not hits:
        return rng.choice([
            f"Trong danh sách hiện tại chưa có việc {label}. Bạn thử nới địa điểm, mức lương hoặc kỹ năng nhé.",
            f"Mình chưa thấy tin nào {label} trong danh sách. Bạn muốn đổi tiêu chí nào để mình lọc lại?",
        ])
    top = sorted(hits, key=lambda j: -j["salaryMax"])[:3]
    lines = "\n".join(
        f"- **{j['title']}** tại **{j['company']}**: {j['location']} ({j['workMode']}), {j['salaryText']}"
        for j in top)
    head = f"Có **{len(hits)}** việc {label}"
    head += f", đây là {len(top)} việc có lương cao nhất:" if len(hits) > 3 else ":"
    return f"{head}\n{lines}\n{tags(top)}"


def add_search(key, label, questions, pred):
    hits = [j for j in JOBS if pred(j)]
    if len(hits) > CONTEXT_SIZE:
        return
    for q in questions:
        system = system_with(hits, exclude=[j for j in JOBS if pred(j)])
        add(key, chat(system, vary(q), answer_search(label, hits)))


# ---------- 1. Tìm việc theo tiêu chí ----------
for skill in sorted({s for j in JOBS for s in j["skills"]}):
    add_search(("skill", skill), f"cần {skill}", rng.sample([
        f"Có việc nào cần {skill} không?",
        f"Mình biết {skill}, tìm giúp mình việc phù hợp",
        f"Tìm job {skill} giúp mình",
        f"Chỗ nào đang tuyển người làm được {skill}?"], 2), lambda j: skill in j["skills"])

PLACES = ["Hà Nội", "TP. Hồ Chí Minh", "Đà Nẵng", "Remote", "Hải Phòng", "Cần Thơ"]
for place in PLACES:
    for low in [15, 20, 25, 30, 40, 60]:
        add_search(("place", place, low), f"ở {place} có khung lương đạt từ {low} triệu", [
            rng.choice([f"Tìm việc ở {place} lương từ {low} triệu",
                        f"{place} có job nào được {low} củ trở lên không?",
                        f"Mình muốn làm ở {place}, lương ít nhất {low}tr"])],
            lambda j: j["location"] == place and j["salaryMax"] >= low)

for level, text in [("Intern / Fresher", "Intern/Fresher"), ("Junior", "Junior"),
                    ("Middle", "Middle"), ("Senior", "Senior")]:
    for place in PLACES[:4]:
        add_search(("level", level, place), f"cấp độ {text} ở {place}", [
            f"Có việc {text} nào ở {place} không?"],
            lambda j: j["experience"] == level and j["location"] == place)

# Kỹ năng kết hợp địa điểm
for skill in sorted({s for j in JOBS for s in j["skills"]}):
    for place in rng.sample(PLACES[:4], 2):
        add_search(("skill_place", skill, place), f"cần {skill} ở {place}", [
            rng.choice([f"Mình biết {skill}, có việc nào ở {place} không?",
                        f"Tìm việc {skill} tại {place}"])],
            lambda j: skill in j["skills"] and j["location"] == place)

# ---------- 2. Hỏi chi tiết từng job ----------
for j in JOBS:
    name = f"{j['title']} ở {j['company']}"
    bullets = lambda items: "\n".join(f"- {x}" for x in items)
    facts = {
        "salary": ([f"{name} lương bao nhiêu?", f"Mức lương vị trí {name}?"],
                   f"Vị trí **{name}** có mức lương **{j['salaryText']}**."),
        "deadline": ([f"Hạn nộp hồ sơ {name} là khi nào?", f"{name} còn nhận CV tới ngày nào?"],
                     f"Hạn nộp hồ sơ vị trí **{name}** là **{j['deadline']}**."),
        "req": ([f"{name} yêu cầu gì?", f"Muốn ứng tuyển {name} cần những gì?"],
                f"Yêu cầu của vị trí **{name}**:\n{bullets(j['requirements'])}"),
        "benefit": ([f"{name} có phúc lợi gì?", f"Đãi ngộ của {name} thế nào?"],
                    f"Quyền lợi tại vị trí **{name}**:\n{bullets(j['benefits'])}"),
        "where": ([f"{name} làm ở đâu, có remote không?", f"Hình thức làm việc của {name}?"],
                  f"Địa điểm: **{j['location']}**, hình thức: **{j['workMode']}**."),
        "work": ([f"{name} làm công việc gì?", f"Mô tả công việc {name} giúp mình"],
                 f"Công việc chính của vị trí **{name}**:\n{bullets(j['description'])}"),
    }
    detail = f"\n\nCHI TIẾT {j['id']}: hạn nộp {j['deadline']}."
    for kind, (questions, ans) in facts.items():
        extra = {"req": "requirements", "benefit": "benefits", "work": "description"}.get(kind)
        note = detail + (f" {extra}: " + " ".join(j[extra]) if extra else "")
        add((kind, j["id"]), chat(system_with([j]) + note, vary(rng.choice(questions)),
                                  f"{ans}\n{tags([j])}"))

    # Câu hỏi thử phỏng vấn lấy từ yêu cầu của chính job đó
    add(("interview", j["id"]), chat(
        system_with([j]),
        f"Phỏng vấn thử mình vị trí {name}",
        f"Mình bắt đầu nhé, mỗi lượt một câu.\n\n**Câu 1:** Vị trí này cần **{j['skills'][0]}** và "
        f"**{j['skills'][1]}**. Bạn đã dùng hai kỹ năng này trong việc gì, và phần nào do bạn trực tiếp làm?",
        vary("Mình mới dùng trong đồ án ở trường thôi"),
        "Đồ án vẫn là trải nghiệm đáng kể. Bạn nên nói rõ **mục tiêu**, **phần bạn làm** và **kết quả**.\n\n"
        f"**Câu 2:** Trong đồ án đó, khó khăn lớn nhất khi dùng **{j['skills'][0]}** là gì và bạn xử lý thế nào?"))

# ---------- 3. So sánh hai job ----------
pairs = [(a, b) for i, a in enumerate(JOBS) for b in JOBS[i + 1:] if a["category"] == b["category"]]
for a, b in rng.sample(pairs, min(30, len(pairs))):
    higher = a if a["salaryMax"] >= b["salaryMax"] else b
    ans = "\n".join(
        f"- **{j['title']}** ({j['company']}): {j['salaryText']}, {j['location']} ({j['workMode']}), "
        f"cấp độ {j['experience']}" for j in (a, b))
    ans += (f"\n\nTrần lương cao hơn thuộc về **{higher['company']}**. "
            f"Bạn nên chọn theo kỹ năng mình có và nơi làm việc phù hợp.\n{tags([a, b])}")
    add(("compare", a["id"], b["id"]), chat(
        system_with([a, b]), vary(f"So sánh giúp mình việc ở {a['company']} và {b['company']}"), ans))

# ---------- 4. Hỏi thứ không có trong dữ liệu ----------
for role in ["Bác sĩ", "Phi công", "Giáo viên mầm non", "Đầu bếp", "Kiến trúc sư", "Luật sư",
             "Dược sĩ", "Lái xe tải", "Hướng dẫn viên du lịch", "Kỹ sư xây dựng", "Thợ điện", "Y tá"]:
    add(("missing", role), chat(
        system_with([]), vary(f"Có tuyển {role} không?"),
        f"Trong danh sách hiện tại chưa có việc **{role}**. Mình vẫn có thể giúp bạn chỉnh CV "
        "hoặc luyện phỏng vấn cho vị trí này."))

for company in ["Google", "Samsung", "Grab", "Lazada", "BIDV", "Microsoft"]:
    add(("unknown_company", company), chat(
        system_with([]), vary(f"{company} trả lương bao nhiêu?"),
        f"Danh sách hiện tại không có tin của **{company}**, nên mình không đưa ra con số. "
        "Bạn nên xem tin tuyển dụng chính thức của công ty."))


def handwritten():
    for i, rec in enumerate(load_seed(SEED_PATH)):
        msgs = rec["messages"]
        msgs[0]["content"] = SYSTEM_PROMPT
        for m in msgs:
            m["content"] = m["content"].replace("14 việc làm đang tuyển", f"{len(JOBS)} việc làm đang tuyển")
        ids = re.findall(r"job-\d+", " ".join(m["content"] for m in msgs if m["role"] == "assistant"))
        if ids:
            msgs[0]["content"] = system_with([BY_ID[x] for x in dict.fromkeys(ids)])
        add(("hoi_thoai_mau", i), rec)


def topics():
    """Mỗi cách hỏi cho 2 mẫu: có và không có danh sách việc làm. Cách hỏi cuối (nếu đủ 3) để dành cho val."""
    full = SYSTEM_PROMPT + "\n\nDANH SÁCH VIỆC LÀM:\n" + "\n".join(brief(j) for j in JOBS)
    train, val = [], []
    for e in load_entries():
        held = e["q"][-1:] if len(e["q"]) >= 3 else []
        for q in e["q"]:
            target = val if q in held else train
            target.append((e["category"], chat(SYSTEM_PROMPT, q, e["a"])))
            if q not in held:
                variant = no_accent(q).lower()
                target.append((e["category"], chat(full, variant if variant != q else q.upper(), e["a"])))
    return train, val


LABELS = {
    "skill": "tim_viec", "place": "tim_viec", "level": "tim_viec", "skill_place": "tim_viec",
    "salary": "chi_tiet_viec", "deadline": "chi_tiet_viec", "req": "chi_tiet_viec", "benefit": "chi_tiet_viec",
    "where": "chi_tiet_viec", "work": "chi_tiet_viec", "compare": "so_sanh_viec",
    "interview": "phong_van_theo_viec", "missing": "khong_co_du_lieu", "unknown_company": "khong_co_du_lieu",
}


def write_card(train_cats, val_cats):
    rows = "\n".join(f"| {c} | {train_cats[c]} | {val_cats[c]} |" for c in sorted(set(train_cats) | set(val_cats)))
    entries = load_entries()
    (OUT_DIR / "DATASET.md").write_text(f"""# Bộ dữ liệu TimViec

File này do `build_dataset.py` tạo ra, đừng sửa tay.

## Nguồn
- `sources/*.md`: {len(entries)} mục hỏi đáp, {sum(len(e['q']) for e in entries)} cách hỏi (nhóm tự soạn).
- `sources/hoi_thoai_mau.jsonl`: hội thoại nhiều lượt tự soạn.
- `public/data/jobs.js`: {len(JOBS)} tin tuyển dụng demo, dùng để sinh mẫu về việc làm.

## Định dạng
Mỗi dòng: `{{"messages": [{{"role": "system"}}, {{"role": "user"}}, {{"role": "assistant"}}]}}`.
System prompt chứa luật trong `backend/rules.json`, có thể kèm danh sách việc làm.

## Số mẫu theo nhóm
| Nhóm | Train | Val |
|---|---|---|
{rows}
| **Tổng** | **{sum(train_cats.values())}** | **{sum(val_cats.values())}** |

## Cách sửa
Thêm mục vào file trong `sources/` rồi chạy lại `build_dataset.py` và `validate_dataset.py`.

## Hạn chế
- Dữ liệu do nhóm tự soạn và sinh theo mẫu, chưa có hội thoại thật của người dùng.
- Phần luật lao động chỉ để tham khảo, cần kiểm tra lại khi luật thay đổi.
- Val gồm các cách hỏi khác của chủ đề đã học, nên không đo được khả năng gặp chủ đề mới.
""", encoding="utf-8")


def main():
    write_faq()
    handwritten()
    topic_train, topic_val = topics()
    keys = list(groups)
    rng.shuffle(keys)
    pool = [k for k in keys if k[0] != "hoi_thoai_mau"]
    val_keys = set(pool[: int(len(pool) * 0.1)])
    cat = lambda k: LABELS.get(k[0], k[0])
    train = topic_train + [(cat(k), r) for k in keys if k not in val_keys for r in groups[k]]
    val = topic_val + [(cat(k), r) for k in keys if k in val_keys for r in groups[k]]
    rng.shuffle(train)

    # câu dùng để đánh giá (test_mu.jsonl) không được xuất hiện trong dữ liệu train
    held_out = set()
    test = OUT_DIR / "test_mu.jsonl"
    if test.exists():
        held_out = {json.loads(l)["q"].strip().lower() for l in test.read_text(encoding="utf-8").splitlines() if l.strip()}
    train = [(c, r) for c, r in train if not any(m["content"].strip().lower() in held_out
                                                 for m in r["messages"] if m["role"] == "user")]

    for _, r in train + val:  # mọi ID được gợi ý phải nằm trong ngữ cảnh (nếu có ngữ cảnh)
        system = r["messages"][0]["content"]
        if "DANH SÁCH VIỆC LÀM:\n- [" in system:
            for m in r["messages"][1:]:
                if m["role"] == "assistant":
                    for tag in re.findall(r"\[JOBS:([^\]]+)\]", m["content"]):
                        assert all(f"[{x}]" in system for x in tag.split(",")), tag

    records = [r for _, r in train]
    write_jsonl(OUT_DIR / "train_chat.jsonl", records)
    write_jsonl(OUT_DIR / "val_chat.jsonl", [r for _, r in val])
    write_jsonl(OUT_DIR / "train_gemini.jsonl", [to_gemini_format(r) for r in records])
    write_card(Counter(c for c, _ in train), Counter(c for c, _ in val))
    print(f"Train: {len(train)} | Val: {len(val)}")


if __name__ == "__main__":
    main()
