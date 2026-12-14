"""
Trợ lý lai cho TimViec. Mỗi câu hỏi đi theo một trong các đường:
  rule   - quy tắc an toàn và câu ngoài phạm vi (câu trả lời cố định)
  faq    - truy xuất câu trả lời đã kiểm duyệt trong faq.json (TF-IDF)
  filter - lọc và tra cứu việc làm bằng code, không để model tự bịa
  llm    - phần còn lại mới đưa cho mô hình, kèm tài liệu truy xuất được
"""
import json
import math
import re
import unicodedata
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
JOBS_PATH = ROOT / "public" / "data" / "jobs.js"


def norm(text: str) -> str:
    text = unicodedata.normalize("NFD", text.lower().replace("đ", "d"))
    return "".join(c for c in text if unicodedata.category(c) != "Mn")


def has(text: str, *phrases: str) -> bool:
    return any(re.search(rf"(?<![a-z0-9]){re.escape(p)}(?![a-z0-9])", text) for p in phrases)


def load_jobs(path: Path = JOBS_PATH) -> list[dict]:
    raw = path.read_text(encoding="utf-8")
    body = re.search(r"window\.JOBS_DATA\s*=\s*(\[.*\])\s*;?\s*$", raw, re.S).group(1)
    return json.loads(re.sub(r"(?m)^(\s*)([A-Za-z_]\w*):", r'\1"\2":', body))


class Retriever:
    """TF-IDF trên từ, cặp từ và cụm 3 ký tự (chịu được gõ không dấu, sai nhẹ)."""

    def __init__(self, entries: list[dict]):
        self.docs = [(e, self._grams(q)) for e in entries for q in e["q"]]
        df = Counter(g for _, grams in self.docs for g in grams)
        self.idf = {g: math.log((1 + len(self.docs)) / (1 + n)) + 1 for g, n in df.items()}
        self.vectors = [(e, self._vector(grams)) for e, grams in self.docs]

    @staticmethod
    def _grams(text: str) -> Counter:
        words = re.findall(r"[a-z0-9]+", norm(text))
        grams = Counter(words) + Counter(" ".join(p) for p in zip(words, words[1:]))
        for w in words:
            grams.update(f"#{w[i:i + 3]}" for i in range(len(w) - 2))
        return grams

    def _vector(self, grams: Counter) -> dict:
        vec = {g: n * self.idf.get(g, 3.0) for g, n in grams.items()}
        size = math.sqrt(sum(v * v for v in vec.values())) or 1.0
        return {g: v / size for g, v in vec.items()}

    def search(self, query: str, top_k: int = 3) -> list[tuple[float, dict]]:
        q = self._vector(self._grams(query))
        best: dict[str, tuple[float, dict]] = {}
        for entry, vec in self.vectors:
            score = sum(v * vec.get(g, 0.0) for g, v in q.items())
            if score > best.get(entry["id"], (-1, None))[0]:
                best[entry["id"]] = (score, entry)
        return sorted(best.values(), key=lambda x: -x[0])[:top_k]


# Luật của chatbot nằm trong rules.json (mô tả ở LUAT_CHATBOT.md)
RULEBOOK = json.loads((HERE / "rules.json").read_text(encoding="utf-8"))
REPLIES = RULEBOOK["replies"]
SYSTEM_PROMPT = RULEBOOK["system_prompt"] + "\nQUY TẮC:\n" + "\n".join(f"- {r}" for r in RULEBOOK["rules"])


def word_match(pattern: str, q: str) -> bool:
    return re.search(rf"(?<![a-z0-9])(?:{pattern})(?![a-z0-9])", q) is not None


def fixed_reply(q: str) -> str | None:
    """Câu trả lời cố định: an toàn và chào hỏi. q đã qua norm()."""
    for rule in RULEBOOK["safety"]:
        if word_match(rule["pattern"], q):
            return rule["reply"]
    if re.fullmatch(r"(xin )?(chao|hello|hi|alo)( ban| ad| bot| a)?[ !.]*", q):
        return REPLIES["greeting"]
    if re.fullmatch(r"(ok |oke |vang |da )?(cam on|thank|thanks|tks)( ban| ad| nhe| nha| nhieu| a)*[ !.]*", q):
        return REPLIES["thanks"]
    return None


PLACES = {
    "Hà Nội": ("ha noi", "hn"),
    "TP. Hồ Chí Minh": ("ho chi minh", "hcm", "tphcm", "sai gon"),
    "Đà Nẵng": ("da nang",),
    "Remote": ("remote", "tu xa"),
}
OTHER_PLACES = ("hue", "can tho", "hai phong", "nha trang", "binh duong", "dong nai", "vinh", "da lat",
                "quang ninh", "bac ninh", "thanh hoa", "nghe an", "nhat ban", "singapore")
# từ người dùng hay gõ -> kỹ năng trong jobs.js (ngoài tên kỹ năng gốc)
SKILL_ALIASES = {
    "reactjs": "React", "js": "JavaScript", "nodejs": "Node.js", "node": "Node.js", "nextjs": "Next.js",
    "k8s": "Kubernetes", "postgres": "PostgreSQL", "powerbi": "Power BI", "bao mat": "Cybersecurity",
    "tailwind": "Tailwind CSS",
}
ROLES = {  # từ khóa vai trò -> các job id
    "frontend": ("job-01", "job-02"), "front end": ("job-01", "job-02"), "backend": ("job-03", "job-12"),
    "fullstack": ("job-04",), "ai engineer": ("job-05",), "data analyst": ("job-06",),
    "phan tich du lieu": ("job-06",), "data": ("job-06",), "ui ux": ("job-07",), "thiet ke": ("job-07",),
    "marketing": ("job-08", "job-09"), "content": ("job-09",), "sales": ("job-10",), "kinh doanh": ("job-10",),
    "business analyst": ("job-11",), "ba": ("job-11",), "java developer": ("job-12",),
    "tuyen dung": ("job-13",), "nhan su": ("job-13",), "recruiter": ("job-13",),
    "tester": ("job-14",), "qa": ("job-14",), "soc": ("job-15",), "soc analyst": ("job-15",),
    "pentest": ("job-15",), "an ninh mang": ("job-15",), "devops": ("job-16",),
}
COMPANIES = {
    "job-01": ("fpt",), "job-02": ("tiki",), "job-03": ("momo",), "job-04": ("base vn", "base.vn"),
    "job-05": ("vinai",), "job-06": ("shopee",), "job-07": ("zalopay",), "job-08": ("ghtk",),
    "job-09": ("coolmate",), "job-10": ("misa",), "job-11": ("viettel digital",), "job-12": ("techcombank",),
    "job-13": ("topdev",), "job-14": ("kms",), "job-15": ("viettel cyber",), "job-16": ("vng",),
}
# nghề không có trong dữ liệu: trả lời "chưa có" thay vì lọc bừa
OTHER_JOBS = ("bac si", "dau bep", "phu bep", "phi cong", "tiep vien", "giao vien", "gia su", "ke toan", "luat su",
              "duoc si", "y ta", "dieu duong", "lai xe", "tai xe", "shipper", "bao ve", "phuc vu", "pha che",
              "huong dan vien", "xay dung", "tho dien", "co khi", "kien truc su", "le tan", "thu ngan", "cong nhan",
              "golang", "php", "ruby", "flutter", "android", "ios", "unity", "blockchain")
WORK_MODES = {"Hybrid": ("hybrid",), "Onsite": ("onsite", "len cty", "len cong ty", "tai van phong")}
UNKNOWN_COMPANIES = ("google", "netflix", "samsung", "grab", "lazada", "microsoft", "amazon", "meta", "bidv",
                     "vingroup", "apple", "tiktok", "intel", "lg")
EXTRA_CAREER_TERMS = (
    "react", "reactjs", "vue", "angular", "nextjs", "node", "nodejs", "nestjs", "typescript", "javascript",
    "python", "fastapi", "django", "java", "spring", "golang", "php", "ruby", "flutter", "kotlin", "swift",
    "docker", "kubernetes", "k8s", "aws", "azure", "gcp", "terraform", "ci/cd", "linux", "git",
    "sql", "mysql", "postgresql", "postgres", "mongodb", "redis", "kafka", "power bi", "powerbi", "tableau", "excel",
    "figma", "wireframe", "design system", "rest api", "graphql", "microservices", "playwright", "selenium", "postman",
    "siem", "owasp", "wireshark", "llm", "rag", "langchain", "agile", "scrum", "b2b", "saas", "crm", "seo", "ads",
)
ROLE_TERMS = {
    "frontend": ("frontend", "front end", "front-end", "react", "vue", "angular", "nextjs"),
    "front end": ("frontend", "front end", "front-end", "react", "vue", "angular"),
    "backend": ("backend", "back end", "back-end", "node", "java", "python", "spring", "fastapi", "golang"),
    "fullstack": ("fullstack", "full stack", "full-stack"),
    "ai engineer": ("ai engineer", "llm", "machine learning", "rag", "ai "),
    "data analyst": ("data analyst", "phan tich du lieu", "power bi", "sql", "bi"),
    "phan tich du lieu": ("data analyst", "phan tich du lieu", "power bi", "sql"),
    "data": ("data", "sql", "analytics", "bi"),
    "ui ux": ("ui/ux", "ui ux", "product design", "figma", "designer"),
    "thiet ke": ("designer", "design", "ui/ux", "figma"),
    "marketing": ("marketing", "seo", "ads", "social", "content"),
    "content": ("content", "copywriting", "social"),
    "sales": ("sales", "business development", "kinh doanh", "b2b"),
    "kinh doanh": ("sales", "business development", "kinh doanh"),
    "business analyst": ("business analyst", "it ba", "srs"),
    "ba": ("business analyst", "it ba"),
    "java developer": ("java", "spring boot"),
    "tuyen dung": ("tuyen dung", "recruiter", "talent", "hr"),
    "nhan su": ("nhan su", "hr", "recruiter", "tuyen dung"),
    "recruiter": ("recruiter", "tuyen dung", "talent", "hr"),
    "tester": ("tester", "qa", "qc", "playwright", "selenium"),
    "qa": ("qa", "tester", "qc", "automation test"),
    "soc": ("soc", "an ninh mang", "cyber", "siem"),
    "soc analyst": ("soc", "an ninh mang", "cyber"),
    "pentest": ("pentest", "an ninh mang", "security"),
    "an ninh mang": ("an ninh mang", "cybersecurity", "soc", "pentest"),
    "devops": ("devops", "cloud", "kubernetes", "docker", "sre"),
}
ASPECTS = {
    "salary": ("luong", "thu nhap"),
    "years": ("may nam", "bao nhieu nam", "kinh nghiem"),
    "deadline": ("han nop", "deadline", "toi ngay nao", "den khi nao"),
    "requirements": ("yeu cau", "can nhung gi", "can gi"),
    "benefits": ("phuc loi", "dai ngo", "quyen loi", "che do"),
    "description": ("lam gi", "mo ta", "cong viec gi"),
    "where": ("o dau", "dia diem", "hinh thuc", "co remote"),
}
FILLER = set("""a anh ban biet cac can cap chi cho co con cua cv do duoc gi giup goi hay hien hop job jobs khong ko la lam
luong minh mk mot muon nao nganh nguoi nha nhe nhung o phu rang rat ranh se tai tim toi tr trieu tu cu tuyen dung
viec vi tri voi y em dang cong ty level do tren duoi it nhat len thanh pho tp voi va hoac ve them""".split())


class Assistant:
    def __init__(self, llm=None, jobs=None):
        """llm: hàm nhận list messages, trả chuỗi. None nghĩa là chạy không cần model."""
        self.llm = llm
        self.faq = Retriever(json.loads((HERE / "faq.json").read_text(encoding="utf-8")))
        self.update_jobs(jobs or load_jobs())

    def update_jobs(self, jobs: list[dict]) -> None:
        """Cập nhật danh sách việc làm (từ LinkedIn hoặc cache) và tái lập chỉ mục tìm kiếm."""
        self.jobs = list(jobs or [])
        self.by_id = {j["id"]: j for j in self.jobs}
        self.skills = {norm(s): s for j in self.jobs for s in j.get("skills", [])}
        self.skills.update(SKILL_ALIASES)
        self.companies = {}
        for j in self.jobs:
            jid = j["id"]
            if jid in COMPANIES:
                self.companies[jid] = COMPANIES[jid]
            else:
                comp_norm = norm(j.get("company", "")).strip()
                aliases = [comp_norm] if comp_norm else []
                first_tok = comp_norm.split()[0] if comp_norm else ""
                if len(first_tok) >= 3 and first_tok not in aliases:
                    aliases.append(first_tok)
                if aliases:
                    self.companies[jid] = tuple(aliases)

    def _role_job_ids(self, role_key: str) -> set[str]:
        ids = {i for i in ROLES.get(role_key, ()) if i in self.by_id}
        terms = ROLE_TERMS.get(role_key, (role_key,))
        for j in self.jobs:
            blob = norm(f"{j.get('title', '')} {j.get('category', '')} {' '.join(j.get('skills', []))}")
            if any(has(blob, t) for t in terms):
                ids.add(j["id"])
        return ids

    # ----- nhận diện -----
    def _job_ids(self, q: str) -> list[str]:
        return [i for i, names in self.companies.items() if has(q, *names) and i in self.by_id]

    def _criteria(self, q: str) -> dict:
        skills, roles = [], []
        # kỹ năng và vai trò dò độc lập: "SOC" vừa là kỹ năng vừa là vai trò
        used = []
        for key in sorted(self.skills, key=len, reverse=True):
            if has(q, key) and not any(has(u, key) for u in used):
                skills.append(self.skills[key])
                used.append(key)
        for key in sorted(ROLES, key=len, reverse=True):
            # "ba" cũng là "ba năm": chỉ tính khi đứng cạnh từ tìm việc
            if key == "ba" and not re.search(r"(viec|tuyen|job|vi tri) ba(?![a-z0-9])|(?<![a-z0-9])ba (ben|o) ", q):
                continue
            if has(q, key) and not any(has(u, key) for u in roles):
                roles.append(key)
        rest = q
        # "nhà tuyển dụng" không phải vị trí tuyển dụng nhân sự
        roles = [r for r in roles if not (r == "tuyen dung" and not re.search(r"(?<!nha )(?<!tin )(viec|job|vi tri|lam) (ve )?tuyen dung", q))]
        for key in sorted(used + roles, key=len, reverse=True):
            rest = re.sub(rf"(?<![a-z0-9]){re.escape(key)}(?![a-z0-9])", " ", rest)
        place = next((p for p, names in PLACES.items() if has(q, *names)), None)
        other = next((p for p in OTHER_PLACES if has(q, p)), None)
        salary = re.search(r"(\d+)\s*(tr|trieu|cu)(?![a-z])", q)
        level = next((lv for lv, names in {"Intern / Fresher": ("intern", "fresher", "thuc tap"),
                                           "Junior": ("junior",), "Middle": ("middle",),
                                           "Senior": ("senior",)}.items() if has(q, *names)), None)
        for names in list(PLACES.values()) + [OTHER_PLACES, ("intern", "fresher", "thuc tap", "junior",
                                                             "middle", "senior")]:
            for name in names:
                rest = re.sub(rf"(?<![a-z0-9]){re.escape(name)}(?![a-z0-9])", " ", rest)
        leftover = [w for w in re.findall(r"[a-z]+", rest) if w not in FILLER and len(w) > 1]
        mode = next((m for m, names in WORK_MODES.items() if has(q, *names)), None)
        years = re.search(r"(?:khong qua|duoi|toi da|moi co|chi co) (\d+) nam", q)
        if has(q, "khong can kinh nghiem", "chua co kinh nghiem", "moi ra truong"):
            years, max_years = None, 0
        else:
            max_years = int(years.group(1)) if years else None
        month = re.search(r"(?:het han|han nop|deadline)[^?]*thang (\d{1,2})", q)
        return {"mode": mode, "max_years": max_years,
                "month": int(month.group(1)) if month else None,
                "min_salary": has(q, "khoi diem", "toi thieu"), "skills": skills, "roles": roles, "place": place, "other_place": other,
                "salary": int(salary.group(1)) if salary else 0, "level": level, "leftover": leftover}

    # ----- trả lời bằng code -----
    @staticmethod
    def _line(j: dict) -> str:
        return f"- **{j['title']}** tại **{j['company']}**: {j['location']} ({j['workMode']}), {j['salaryText']}"

    def _search(self, c: dict) -> str:
        hits = self.jobs
        if c["other_place"]:
            hits = []
        if c["skills"]:  # ưu tiên job khớp nhiều kỹ năng nhất
            hits = [j for j in hits if set(c["skills"]) & set(j.get("skills", []))
                    or any(has(norm(" ".join(j.get("requirements", []))), norm(s)) for s in c["skills"])
                    or any(has(norm(j.get("title", "")), norm(s)) for s in c["skills"])]
        if c["roles"]:
            ids = {i for r in c["roles"] for i in self._role_job_ids(r)}
            hits = [j for j in hits if j["id"] in ids]
        if c["place"]:
            hits = [j for j in hits if (j["workMode"] == "Remote" if c["place"] == "Remote"
                                        else j["location"] == c["place"])]
        if c["level"]:
            hits = [j for j in hits if j["experience"] == c["level"]]
        if c["salary"]:
            key = "salaryMin" if c.get("min_salary") else "salaryMax"
            hits = [j for j in hits if j.get(key, 0) >= c["salary"]]
        if c.get("mode"):
            hits = [j for j in hits if j["workMode"] == c["mode"]]
        if c.get("max_years") is not None:
            hits = [j for j in hits if j.get("minYears", 0) <= c["max_years"]]
        if c.get("month"):
            hits = [j for j in hits if "/" in j.get("deadline", "") and int(j["deadline"].split("/")[1]) == c["month"]]
        if not hits:
            return "Trong danh sách hiện tại chưa có việc khớp yêu cầu này. Bạn thử đổi kỹ năng, địa điểm hoặc mức lương."
        hits = sorted(hits, key=lambda j: (-len(set(c["skills"]) & set(j.get("skills", []))), -j.get("salaryMax", 0)))
        top = hits[:8]
        head = f"Có **{len(hits)}** việc khớp" + (", đây là 8 việc đầu:" if len(hits) > 8 else ":")
        return head + "\n" + "\n".join(self._line(j) + (f", hạn {j['deadline']}" if c.get("month") else "") for j in top) + f"\n[JOBS:{','.join(j['id'] for j in top)}]"

    def _fact(self, j: dict, aspect: str) -> str:
        name = f"**{j['title']}** tại **{j['company']}**"
        bullets = lambda key: "\n".join(f"- {x}" for x in j.get(key, []))
        text = {
            "salary": f"{name} có mức lương **{j['salaryText']}** mỗi tháng.",
            "years": f"{name} yêu cầu cấp độ **{j['experience']}**, "
                     + (f"từ **{j['minYears']} năm** kinh nghiệm." if j.get("minYears") else "không đòi số năm kinh nghiệm."),
            "deadline": f"Hạn nộp hồ sơ {name} là **{j['deadline']}**.",
            "requirements": f"Yêu cầu của {name}:\n{bullets('requirements')}",
            "benefits": f"Quyền lợi tại {name}:\n{bullets('benefits')}",
            "description": f"Công việc của {name}:\n{bullets('description')}",
            "where": f"{name}: {j['location']}, hình thức **{j['workMode']}**.",
        }.get(aspect, f"{name}: {j['location']} ({j['workMode']}), {j['salaryText']}. {j['summary']}")
        if j.get("linkedinUrl"):
            text += f"\n🔗 Nguồn LinkedIn: {j['linkedinUrl']}"
        return f"{text}\n[JOBS:{j['id']}]"

    def _job_answer(self, message: str, q: str, system: str) -> str | None:
        unknown = next((c for c in UNKNOWN_COMPANIES if has(q, c) and not self._job_ids(q)), None)
        if unknown:
            return (f"Danh sách hiện tại không có tin của **{unknown.title()}**, nên mình không đưa ra thông tin "
                    "hay con số nào. Bạn nên xem tin tuyển dụng chính thức của công ty.")
        aspect = next((a for a, names in ASPECTS.items() if has(q, *names)), None)
        ids = self._job_ids(q)
        c = self._criteria(q)
        if len(ids) >= 2 and (c["roles"] or c["skills"]):
            role_set = {i for r in c["roles"] for i in self._role_job_ids(r)}
            narrowed = [
                i for i in ids
                if (not role_set or i in role_set)
                and (not c["skills"] or set(c["skills"]) & set(self.by_id[i].get("skills", [])))
            ]
            if narrowed:
                ids = narrowed
        if len(ids) >= 2:
            jobs = [self.by_id[i] for i in ids[:3]]
            return "So sánh nhanh:\n" + "\n".join(map(self._line, jobs)) + f"\n[JOBS:{','.join(ids[:3])}]"
        if ids:
            return self._fact(self.by_id[ids[0]], aspect)
        role_ids = {i for r in c["roles"] for i in self._role_job_ids(r)}
        if aspect and len(role_ids) == 1 and not c["salary"] and not has(q, "tim"):
            return self._fact(self.by_id[role_ids.pop()], aspect)

        if has(q, "hop voi cv", "theo cv", "phu hop voi cv", "cv hien tai"):
            found = re.search(r"- Kỹ năng: (.+)", system)
            cv = self._criteria(norm(found.group(1))) if found else None
            if cv and cv["skills"]:
                return self._search({**cv, "roles": [], "place": None, "level": None, "salary": 0,
                                     "mode": None, "max_years": None, "month": None})
            return "Bạn hãy nhập kỹ năng ở mục **Tạo CV** (hoặc ghi ngay trong câu hỏi) để mình lọc việc phù hợp."

        if has(q, "sap het han", "het han som", "han som nhat"):
            dated = [j for j in self.jobs if "/" in j.get("deadline", "")]
            if not dated:
                return "Các tin hiện tại từ LinkedIn đang mở tuyển trực tuyến. Bạn có thể bấm từng tin để xem trạng thái mới nhất."
            day = lambda j: tuple(int(x) for x in reversed(j["deadline"].split("/")))
            first = min(map(day, dated))
            hits = [j for j in dated if day(j) == first]
            return ("Tin hết hạn sớm nhất:\n" + "\n".join(f"{self._line(j)}, hạn **{j['deadline']}**" for j in hits)
                    + f"\n[JOBS:{','.join(j['id'] for j in hits)}]")

        if has(q, *OTHER_JOBS) and has(q, "viec", "job", "tuyen") and not c["skills"] and not role_ids:
            return "Trong danh sách hiện tại chưa có việc đúng ngành này. Bạn thử vị trí hoặc kỹ năng khác nhé."
        wants_job = has(q, "viec", "job", "jobs", "tuyen", "vi tri", "cho nao", "tin nao", "het han")
        if has(q, "chuan bi", "on nhung gi", "on gi", "lam sao", "cach nao", "vi sao", "tai sao", "burnout", "dong luc"):
            return None
        named = c["skills"] or c["roles"]
        filtered = (c["place"] or c["other_place"] or c["salary"] or c["level"] or c["mode"] or c["month"]
                    or c["max_years"] is not None)
        if not (wants_job or (named and filtered)) or not (named or filtered or has(q, "co", "tuyen", "tim")):
            return None
        if not named and not filtered and c["leftover"]:  # hỏi một nghề không có trong dữ liệu
            return "Trong danh sách hiện tại chưa có việc đúng ngành này. Bạn thử vị trí hoặc kỹ năng khác nhé."
        if not named and not filtered:
            return None
        return self._search(c)

    def _asks_fact(self, q: str) -> bool:
        if has(q, "hoc", "lo trinh", "tim", "thu viec"):
            return False
        if not any(has(q, *names) for names in ASPECTS.values()):
            return False
        c = self._criteria(q)
        one_role = len({i for r in c["roles"] for i in self._role_job_ids(r)}) == 1
        return bool(self._job_ids(q)) or (one_role and not c["salary"])

    def _match(self, j: dict, system: str) -> str:
        found = re.search(r"- Kỹ năng: (.+)", system)
        have = set(self._criteria(norm(found.group(1)))["skills"]) if found else set()
        skills = j.get("skills", [])
        matched = [s for s in skills if s in have]
        missing = [s for s in skills if s not in have]
        reqs = j.get("requirements") or ["Xem chi tiết yêu cầu trong mô tả công việc."]
        return (f"**{j['title']}** tại **{j['company']}**:\n"
                f"- Kỹ năng đã khớp: {', '.join(matched) or 'chưa thấy trong CV'}\n"
                f"- Kỹ năng còn thiếu: {', '.join(missing) or 'không thiếu'}\n"
                f"- Yêu cầu chính: {reqs[0]}\n"
                f"Mẹo: nêu một dự án dùng {' và '.join(skills[:2]) or 'kỹ năng cốt lõi'} kèm kết quả cụ thể.\n[JOBS:{j['id']}]")

    # ----- phạm vi -----
    def in_scope(self, messages: list[dict]) -> bool:
        """Chỉ cho qua câu liên quan tìm việc (danh sách cho phép), không chỉ chặn vài từ cấm."""
        users = [norm(m["content"]) for m in messages if m["role"] == "user"]
        q = users[-1]
        strong = word_match(RULEBOOK["strong"], q)
        if word_match(RULEBOOK["off_topic"], q) and not strong:
            return False
        if self._related(q):
            return True
        # câu nối tiếp ngắn ("còn ở HCM thì sao") theo chủ đề của câu trước
        return (len(users) > 1 and len(q) <= 60 and re.search(RULEBOOK["follow_up"], q) is not None
                and self._related(users[-2]))

    def _related(self, q: str) -> bool:
        if word_match(RULEBOOK["in_scope"], q) or self._job_ids(q) or has(q, *UNKNOWN_COMPANIES, *OTHER_JOBS, *EXTRA_CAREER_TERMS):
            return True
        c = self._criteria(q)
        return bool(c["skills"] or c["roles"]) or self.faq.search(q, 1)[0][0] >= 0.45

    def _jobs_context(self, limit: int = 16) -> str:
        lines = []
        for j in self.jobs[:limit]:
            url_part = f" | URL: {j['linkedinUrl']}" if j.get("linkedinUrl") else ""
            lines.append(
                f"- [{j['id']}] {j['title']} | {j['company']} | {j['location']} ({j['workMode']}) "
                f"| {j['salaryText']} | KN: {j['experience']} | Skills: {', '.join(j.get('skills', []))}{url_part}"
            )
        return "\n".join(lines)

    # ----- điều phối -----
    def answer(self, messages: list[dict]) -> dict:
        system = next((m["content"] for m in messages if m["role"] == "system"), "")
        message = next((m["content"] for m in reversed(messages) if m["role"] == "user"), "")
        q = norm(message)
        done = lambda text, source: {"text": text, "source": source}

        tagged = re.search(r"\[((?:job|li)-[a-z0-9_-]+)\]", q)
        if tagged and "phu hop" in q and tagged.group(1) in self.by_id:
            return done(self._match(self.by_id[tagged.group(1)], system), "filter")

        reply = fixed_reply(q)
        if reply:
            return done(reply, "rule")
        interviewing = "CHẾ ĐỘ HIỆN TẠI: interview" in system
        # câu trả lời phỏng vấn có thể nói về mọi thứ, chỉ chặn khi lạc hẳn đề
        if not (self.in_scope(messages) or (interviewing and not word_match(RULEBOOK["off_topic"], q))):
            return done(REPLIES["out_of_scope"], "scope")

        # Yêu cầu dài (viết thư, chấm CV) và phỏng vấn thử cần mô hình sinh văn bản
        generative = (len(message) > 300 or "CHẾ ĐỘ HIỆN TẠI: interview" in system
                      or has(q, "phong van thu", "phong van minh", "cham diem cv", "danh gia cv", "sua cv",
                             "viet thu", "cover letter"))
        if not generative:
            score, entry = self.faq.search(message, 1)[0]
            # hỏi đích danh một tin (lương, yêu cầu...) thì tra dữ liệu trước FAQ
            if self._asks_fact(q):
                return done(self._job_answer(message, q, system), "filter")
            # "có việc X nào..." là hỏi việc, không để FAQ giành mất
            asks_list = re.search(r"(co|tim|kiem) (viec|job)\b.*\bnao\b|^(tim|kiem) (viec|job)\b|(apply|ung tuyen|nop) (duoc )?(cho|viec|job) nao", q)
            if asks_list and not has(q, "hoc", "lo trinh"):
                job = self._job_answer(message, q, system)
                if job:
                    return done(job, "filter")
            if score >= 0.5:
                return done(entry["a"], "faq")
            job = None if has(q, "hoc", "lo trinh") else self._job_answer(message, q, system)
            if job:
                return done(job, "filter")
            if score >= 0.4:
                return done(entry["a"], "faq")
        if self.llm:
            notes = "\n".join(f"- {e['a']}" for s, e in self.faq.search(message, 3) if s >= 0.15)
            guard = "\n\n" + SYSTEM_PROMPT
            if "DANH SÁCH VIỆC LÀM" not in system and self.jobs:
                guard += "\n\nDANH SÁCH VIỆC LÀM HIỆN TẠI:\n" + self._jobs_context()
            if notes:
                guard += "\n\nTÀI LIỆU THAM KHẢO:\n" + notes
            base = system
            rest = [m for m in messages if m["role"] != "system"]
            return done(self.llm([{"role": "system", "content": (base + guard).strip()}] + rest), "llm")
        return done("Mình chưa có câu trả lời chắc chắn cho câu này. Bạn có thể hỏi về việc làm trong danh sách, "
                    "CV, phỏng vấn hoặc lương.", "fallback")
