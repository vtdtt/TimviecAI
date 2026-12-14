"""
Dịch vụ gọi và chuẩn hóa thông tin việc làm từ LinkedIn.

Hỗ trợ:
1. LinkedIn Public Guest Jobs API (không cần API key):
   - https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search
   - https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/{id}
2. RapidAPI (tùy chọn khi cấu hình RAPIDAPI_KEY + LINKEDIN_PROVIDER=jsearch|fresh_linkedin):
   - JSearch: https://jsearch.p.rapidapi.com/search
   - Fresh LinkedIn Scraper: https://fresh-linkedin-scraper-api.p.rapidapi.com/api/v1/job/search
3. Cache TTL trong bộ nhớ + fallback mượt về dữ liệu mẫu cục bộ nếu mạng không truy cập được LinkedIn.
"""
from __future__ import annotations

import html
import json
import os
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

ROOT = Path(__file__).resolve().parent.parent
FALLBACK_JOBS_PATH = ROOT / "public" / "data" / "jobs.js"

LINKEDIN_SEARCH_URL = "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search"
LINKEDIN_DETAIL_URL = "https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/{job_id}"
JSEARCH_URL = "https://jsearch.p.rapidapi.com/search"
FRESH_LINKEDIN_URL = "https://fresh-linkedin-scraper-api.p.rapidapi.com/api/v1/job/search"

DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
}

KNOWN_SKILLS = [
    "React", "TypeScript", "JavaScript", "Next.js", "Vue", "Angular", "HTML", "CSS", "Tailwind CSS",
    "Node.js", "NestJS", "Python", "FastAPI", "Django", "Java", "Spring Boot", "Golang", "Go", "C#", ".NET",
    "PHP", "Ruby", "Flutter", "React Native", "Swift", "Kotlin", "REST API", "GraphQL", "Microservices",
    "SQL", "PostgreSQL", "MySQL", "MongoDB", "Redis", "Kafka", "Docker", "Kubernetes", "AWS", "Azure", "GCP",
    "Terraform", "CI/CD", "Linux", "Git", "Figma", "UI/UX", "Design System", "Wireframe", "User Research",
    "SEO", "Google Ads", "Facebook Ads", "Google Analytics", "Content Marketing", "Copywriting", "TikTok",
    "B2B Sales", "CRM", "SaaS", "Business Analysis", "SRS", "Agile", "Scrum", "Excel", "Power BI", "Tableau",
    "Data Visualization", "LLM", "RAG", "LangChain", "Vector DB", "Machine Learning", "PyTorch",
    "Cybersecurity", "An ninh mạng", "SOC", "SIEM", "Pentest", "OWASP", "Wireshark",
    "QA/QC", "Playwright", "Selenium", "Postman", "API Testing", "Tuyển dụng IT", "Sourcing", "LinkedIn",
]

LOCATION_MAP = {
    "hà nội": "Hanoi, Vietnam",
    "ha noi": "Hanoi, Vietnam",
    "tp. hồ chí minh": "Ho Chi Minh City, Vietnam",
    "tp ho chi minh": "Ho Chi Minh City, Vietnam",
    "hồ chí minh": "Ho Chi Minh City, Vietnam",
    "ho chi minh": "Ho Chi Minh City, Vietnam",
    "sài gòn": "Ho Chi Minh City, Vietnam",
    "sai gon": "Ho Chi Minh City, Vietnam",
    "đà nẵng": "Da Nang, Vietnam",
    "da nang": "Da Nang, Vietnam",
    "việt nam": "Vietnam",
    "vietnam": "Vietnam",
}

WORK_MODE_CODES = {"onsite": "1", "remote": "2", "hybrid": "3"}
EXPERIENCE_CODES = {
    "intern / fresher": "1,2",
    "intern": "1",
    "fresher": "2",
    "junior": "2,3",
    "middle": "3,4",
    "senior": "4",
}

_SEARCH_CACHE: dict[tuple, tuple[float, dict[str, Any]]] = {}
_DETAIL_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_CACHE_TTL = int(os.getenv("LINKEDIN_CACHE_TTL", "600"))


def _strip_tags(raw: str) -> str:
    text = re.sub(r"<br\s*/?>", "\n", raw or "", flags=re.I)
    text = re.sub(r"</?(?:p|div|li|ul|ol|h[1-6]|tr)[^>]*>", "\n", text, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in text.splitlines()]
    return "\n".join(ln for ln in lines if ln)


def _company_logo(company: str) -> str:
    words = [w for w in re.split(r"[^A-Za-z0-9]+", company or "") if w]
    if not words:
        return "LI"
    if len(words) == 1:
        return words[0][:3].upper()
    return "".join(w[0].upper() for w in words[:3])


def _normalize_location(raw_loc: str) -> str:
    low = (raw_loc or "").lower()
    if any(k in low for k in ("hanoi", "ha noi", "hà nội")):
        return "Hà Nội"
    if any(k in low for k in ("ho chi minh", "hồ chí minh", "saigon", "sài gòn", "hcm")):
        return "TP. Hồ Chí Minh"
    if any(k in low for k in ("da nang", "đà nẵng")):
        return "Đà Nẵng"
    if "remote" in low:
        return "Remote"
    cleaned = re.sub(r",\s*Vietnam$", "", raw_loc or "", flags=re.I).strip()
    return cleaned or "Việt Nam"


def _infer_work_mode(title: str, location: str, text: str = "") -> str:
    blob = f"{title} {location} {text}".lower()
    if any(k in blob for k in ("remote", "từ xa", "work from home", "wfh")):
        return "Remote"
    if "hybrid" in blob:
        return "Hybrid"
    return "Onsite"


def _infer_experience(title: str, seniority: str = "", text: str = "") -> tuple[str, int]:
    blob = f"{title} {seniority}".lower()
    if any(k in blob for k in ("intern", "fresher", "thực tập", "entry level", "internship")):
        return "Intern / Fresher", 0
    if any(k in blob for k in ("senior", "lead", "principal", "staff", "mid-senior", "trưởng nhóm")):
        return "Senior", 4
    if "junior" in blob:
        return "Junior", 1
    if "middle" in blob or "associate" in blob:
        return "Middle", 2
    m = re.search(r"(\d+)\s*\+?\s*(?:years?|năm)", text.lower())
    if m:
        yrs = int(m.group(1))
        if yrs >= 4:
            return "Senior", yrs
        if yrs >= 2:
            return "Middle", yrs
        if yrs == 1:
            return "Junior", 1
    return "Middle", 2


def _infer_category(title: str, skills: list[str]) -> str:
    blob = f"{title} {' '.join(skills)}".lower()
    if any(k in blob for k in ("data", "ai ", "ai/", "llm", "machine learning", "analyst", "bi", "rag")):
        return "Data & AI"
    if any(k in blob for k in ("ui/ux", "ux", "ui ", "figma", "designer", "design")):
        return "Thiết kế - UI/UX"
    if any(k in blob for k in ("marketing", "seo", "content", "social", "ads", "brand")):
        return "Marketing - Truyền thông"
    if any(k in blob for k in ("sales", "business development", "kinh doanh", "account")):
        return "Kinh doanh - Sales"
    if any(k in blob for k in ("hr", "recruiter", "talent", "tuyển dụng", "nhân sự", "kế toán", "finance")):
        return "Tài chính - Nhân sự"
    return "IT - Phần mềm"


def _extract_skills(text: str) -> list[str]:
    low = f" {text.lower()} "
    found: list[str] = []
    for skill in KNOWN_SKILLS:
        pat = rf"(?<![a-z0-9]){re.escape(skill.lower())}(?![a-z0-9])"
        if re.search(pat, low) and skill not in found:
            found.append(skill)
    return found[:8] or ["LinkedIn", "Chuyên môn"]


def _parse_salary(text: str) -> tuple[str, int, int]:
    if not text:
        return "Thỏa thuận (LinkedIn)", 0, 0
    m_vn = re.search(r"(\d{1,3})\s*[-–~]\s*(\d{1,3})\s*(?:triệu|tr|trieu|m\b)", text, re.I)
    if m_vn:
        lo, hi = int(m_vn.group(1)), int(m_vn.group(2))
        return f"{lo} - {hi} triệu", lo, hi
    m_usd = re.search(r"\$\s*([\d,]+)\s*[-–]\s*\$?\s*([\d,]+)", text)
    if m_usd:
        lo = int(m_usd.group(1).replace(",", ""))
        hi = int(m_usd.group(2).replace(",", ""))
        # Quy đổi ước lượng sang triệu VNĐ/tháng nếu là lương tháng USD
        if hi <= 15000:
            lo_m = max(1, round(lo * 25 / 1000))
            hi_m = max(lo_m, round(hi * 25 / 1000))
            return f"${lo:,} - ${hi:,} (~{lo_m} - {hi_m} triệu)", lo_m, hi_m
        return f"${lo:,} - ${hi:,}/năm", 0, 0
    return "Thỏa thuận (LinkedIn)", 0, 0


def _days_ago(posted_at: str) -> int:
    if not posted_at:
        return 1
    try:
        dt = datetime.fromisoformat(posted_at[:10]).replace(tzinfo=timezone.utc)
        delta = (datetime.now(timezone.utc) - dt).days
        return max(0, delta)
    except ValueError:
        return 1


def parse_linkedin_guest_cards(html_text: str) -> list[dict[str, Any]]:
    """Phân tích HTML trả về từ LinkedIn Guest seeMoreJobPostings/search."""
    cards = re.findall(r"<li\b[^>]*>([\s\S]*?)</li>", html_text or "", flags=re.I)
    jobs: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    for card in cards:
        urn_match = re.search(r'data-entity-urn=["\']urn:li:jobPosting:(\d+)["\']', card)
        link_match = re.search(r'<a[^>]*class=["\'][^"\']*base-card__full-link[^"\']*["\'][^>]*href=["\']([^"\']+)["\']', card)
        if not link_match:
            link_match = re.search(r'href=["\'](https://[^"\']*linkedin\.com/jobs/view/[^"\']+)["\']', card)

        raw_url = html.unescape(link_match.group(1)).split("?")[0] if link_match else ""
        job_id = urn_match.group(1) if urn_match else ""
        if not job_id and raw_url:
            id_m = re.search(r"-(\d+)(?:/?$)", raw_url)
            if id_m:
                job_id = id_m.group(1)

        title_m = re.search(r'<h3[^>]*base-search-card__title[^>]*>([\s\S]*?)</h3>', card, re.I)
        comp_m = re.search(r'<h4[^>]*base-search-card__subtitle[^>]*>([\s\S]*?)</h4>', card, re.I)
        loc_m = re.search(r'<span[^>]*job-search-card__location[^>]*>([\s\S]*?)</span>', card, re.I)
        time_m = re.search(r'<time[^>]*datetime=["\']([^"\']+)["\'][^>]*>([\s\S]*?)</time>', card, re.I)
        salary_m = re.search(r'<span[^>]*job-search-card__salary-info[^>]*>([\s\S]*?)</span>', card, re.I)

        title = _strip_tags(title_m.group(1)) if title_m else ""
        company = _strip_tags(comp_m.group(1)) if comp_m else ""
        if not title or not company:
            continue

        li_id = job_id or f"anon-{len(jobs) + 1}"
        if li_id in seen_ids:
            continue
        seen_ids.add(li_id)

        raw_loc = _strip_tags(loc_m.group(1)) if loc_m else "Vietnam"
        location = _normalize_location(raw_loc)
        posted_at = time_m.group(1).strip() if time_m else ""
        posted_days = _days_ago(posted_at)
        salary_raw = _strip_tags(salary_m.group(1)) if salary_m else ""
        salary_text, salary_min, salary_max = _parse_salary(salary_raw)
        skills = _extract_skills(title)
        work_mode = _infer_work_mode(title, raw_loc)
        experience, min_years = _infer_experience(title)
        linkedin_url = raw_url or (f"https://www.linkedin.com/jobs/view/{job_id}" if job_id else "https://www.linkedin.com/jobs/")

        jobs.append({
            "id": f"li-{li_id}",
            "linkedinJobId": li_id,
            "linkedinUrl": linkedin_url,
            "source": "linkedin",
            "title": title,
            "company": company,
            "companyLogo": _company_logo(company),
            "category": _infer_category(title, skills),
            "location": location,
            "workMode": work_mode,
            "experience": experience,
            "minYears": min_years,
            "salaryText": salary_text,
            "salaryMin": salary_min,
            "salaryMax": salary_max,
            "postedDaysAgo": posted_days,
            "postedAt": posted_at or datetime.now().strftime("%Y-%m-%d"),
            "deadline": "Đang tuyển (LinkedIn)",
            "skills": skills,
            "summary": f"Tin tuyển dụng vị trí {title} tại {company} ({raw_loc}) lấy trực tiếp từ LinkedIn.",
            "description": [f"Vị trí {title} đang tuyển trên LinkedIn tại {company} ({raw_loc})."],
            "requirements": [f"Kỹ năng liên quan: {', '.join(skills)}.", "Xem chi tiết JD đầy đủ qua nút Xem trên LinkedIn."],
            "benefits": ["Theo chính sách đãi ngộ công bố trên LinkedIn của doanh nghiệp."],
        })
    return jobs


def parse_linkedin_job_detail(html_text: str, base_job: dict[str, Any] | None = None) -> dict[str, Any]:
    """Phân tích HTML chi tiết từ LinkedIn Guest jobPosting/{id}."""
    markup_m = re.search(r'<div[^>]*show-more-less-html__markup[^>]*>([\s\S]*?)</div>', html_text or "", re.I)
    clean_desc = _strip_tags(markup_m.group(1)) if markup_m else ""
    lines = [ln.lstrip("-•* ").strip() for ln in clean_desc.splitlines() if len(ln.strip()) > 8]

    seniority_m = re.search(
        r'Seniority level[\s\S]{0,200}?<span[^>]*description__job-criteria-text[^>]*>([\s\S]*?)</span>',
        html_text or "",
        re.I,
    )
    seniority = _strip_tags(seniority_m.group(1)) if seniority_m else ""

    salary_m = re.search(r'<div[^>]*salary[^>]*>([\s\S]*?)</div>', html_text or "", re.I)
    salary_raw = _strip_tags(salary_m.group(1)) if salary_m else ""
    salary_text, salary_min, salary_max = _parse_salary(salary_raw or clean_desc)

    title = (base_job or {}).get("title", "")
    location = (base_job or {}).get("location", "Việt Nam")
    skills = _extract_skills(f"{title}\n{clean_desc}")
    exp, min_years = _infer_experience(title, seniority, clean_desc)
    work_mode = _infer_work_mode(title, location, clean_desc)

    description_items = lines[:6] if lines else (base_job or {}).get("description", [])
    req_items = [ln for ln in lines if any(k in ln.lower() for k in ("kinh nghiệm", "experience", "yêu cầu", "require", "proficient", "knowledge", "thành thạo"))][:5]
    if not req_items:
        req_items = lines[6:10] or (base_job or {}).get("requirements", [])
    ben_items = [ln for ln in lines if any(k in ln.lower() for k in ("benefit", "quyền lợi", "phúc lợi", "thưởng", "bảo hiểm", "insurance", "bonus", "leave"))][:4]
    if not ben_items:
        ben_items = (base_job or {}).get("benefits", ["Theo chính sách công bố trên LinkedIn."])

    merged = dict(base_job or {})
    merged.update({
        "skills": skills,
        "experience": exp,
        "minYears": min_years,
        "workMode": work_mode,
        "category": _infer_category(title, skills),
        "summary": (lines[0] if lines else merged.get("summary", ""))[:260],
        "description": description_items or merged.get("description", []),
        "requirements": req_items,
        "benefits": ben_items,
    })
    if salary_min or (salary_text and salary_text != "Thỏa thuận (LinkedIn)"):
        merged["salaryText"] = salary_text
        merged["salaryMin"] = salary_min
        merged["salaryMax"] = salary_max
    return merged


def parse_jsearch_response(payload: dict[str, Any]) -> list[dict[str, Any]]:
    """Chuẩn hóa JSON từ RapidAPI JSearch (lọc/gắn nhãn nguồn LinkedIn)."""
    jobs: list[dict[str, Any]] = []
    for idx, item in enumerate(payload.get("data") or []):
        title = (item.get("job_title") or "").strip()
        company = (item.get("employer_name") or "").strip()
        if not title or not company:
            continue
        raw_id = str(item.get("job_id") or f"js-{idx + 1}")
        short_id = re.sub(r"[^A-Za-z0-9]", "", raw_id)[:14] or str(idx + 1)
        desc = (item.get("job_description") or "").strip()
        city = item.get("job_city") or ""
        country = item.get("job_country") or ""
        raw_loc = ", ".join(p for p in (city, country) if p) or "Vietnam"
        location = "Remote" if item.get("job_is_remote") else _normalize_location(raw_loc)
        work_mode = "Remote" if item.get("job_is_remote") else _infer_work_mode(title, raw_loc, desc)
        skills = _extract_skills(f"{title}\n{desc}")
        exp, min_years = _infer_experience(title, "", desc)

        quals = ((item.get("job_highlights") or {}).get("Qualifications") or [])[:5]
        resps = ((item.get("job_highlights") or {}).get("Responsibilities") or [])[:5]
        bens = ((item.get("job_highlights") or {}).get("Benefits") or [])[:4]
        desc_lines = [ln.strip() for ln in desc.splitlines() if len(ln.strip()) > 10][:5]

        salary_text, salary_min, salary_max = _parse_salary(desc)
        if item.get("job_min_salary") and item.get("job_max_salary"):
            lo, hi = int(item["job_min_salary"]), int(item["job_max_salary"])
            period = (item.get("job_salary_period") or "").upper()
            salary_text = f"{lo:,} - {hi:,} ({period or 'GROSS'})"

        posted_at = (item.get("job_posted_at_datetime_utc") or "")[:10]
        jobs.append({
            "id": f"li-{short_id}",
            "linkedinJobId": raw_id,
            "linkedinUrl": item.get("job_apply_link") or "https://www.linkedin.com/jobs/",
            "source": "linkedin",
            "title": title,
            "company": company,
            "companyLogo": _company_logo(company),
            "category": _infer_category(title, skills),
            "location": location,
            "workMode": work_mode,
            "experience": exp,
            "minYears": min_years,
            "salaryText": salary_text,
            "salaryMin": salary_min,
            "salaryMax": salary_max,
            "postedDaysAgo": _days_ago(posted_at),
            "postedAt": posted_at or datetime.now().strftime("%Y-%m-%d"),
            "deadline": "Đang tuyển (LinkedIn)",
            "skills": skills,
            "summary": (desc_lines[0] if desc_lines else f"{title} tại {company}")[:260],
            "description": resps or desc_lines or [f"Vị trí {title} tại {company}."],
            "requirements": quals or [f"Kỹ năng liên quan: {', '.join(skills)}."],
            "benefits": bens or ["Theo chính sách của doanh nghiệp công bố trên LinkedIn."],
        })
    return jobs


def parse_fresh_linkedin_response(payload: dict[str, Any]) -> list[dict[str, Any]]:
    """Chuẩn hóa JSON từ RapidAPI Fresh LinkedIn Scraper API."""
    jobs: list[dict[str, Any]] = []
    for idx, item in enumerate(payload.get("data") or []):
        title = (item.get("title") or "").strip()
        comp_obj = item.get("company")
        company = (comp_obj.get("name") if isinstance(comp_obj, dict) else str(comp_obj or "")).strip()
        if not title or not company:
            continue
        job_id = str(item.get("id") or f"fl-{idx + 1}")
        raw_loc = item.get("location") or "Vietnam"
        desc_plain = _strip_tags(item.get("description") or "")
        desc_lines = [ln.strip() for ln in desc_plain.splitlines() if len(ln.strip()) > 10][:6]
        skills = _extract_skills(f"{title}\n{desc_plain}")
        work_mode = item.get("workplace_type") or _infer_work_mode(title, raw_loc, desc_plain)
        if work_mode.lower() == "on-site":
            work_mode = "Onsite"
        exp, min_years = _infer_experience(title, item.get("seniority_level") or "", desc_plain)
        salary_text, salary_min, salary_max = _parse_salary(desc_plain)
        posted_at = (item.get("posted_date") or "")[:10]

        jobs.append({
            "id": f"li-{job_id}",
            "linkedinJobId": job_id,
            "linkedinUrl": item.get("apply_url") or f"https://www.linkedin.com/jobs/view/{job_id}",
            "source": "linkedin",
            "title": title,
            "company": company,
            "companyLogo": _company_logo(company),
            "category": _infer_category(title, skills),
            "location": _normalize_location(raw_loc),
            "workMode": work_mode,
            "experience": exp,
            "minYears": min_years,
            "salaryText": salary_text,
            "salaryMin": salary_min,
            "salaryMax": salary_max,
            "postedDaysAgo": _days_ago(posted_at),
            "postedAt": posted_at or datetime.now().strftime("%Y-%m-%d"),
            "deadline": "Đang tuyển (LinkedIn)",
            "skills": skills,
            "summary": (desc_lines[0] if desc_lines else f"{title} tại {company}")[:260],
            "description": desc_lines[:4] or [f"Vị trí {title} tại {company}."],
            "requirements": desc_lines[4:7] or [f"Kỹ năng liên quan: {', '.join(skills)}."],
            "benefits": ["Theo chính sách của doanh nghiệp công bố trên LinkedIn."],
        })
    return jobs


def load_fallback_jobs(path: Path = FALLBACK_JOBS_PATH) -> list[dict[str, Any]]:
    """Đọc danh sách việc làm dự phòng từ public/data/jobs.js."""
    raw = path.read_text(encoding="utf-8")
    body = re.search(r"window\.JOBS_DATA\s*=\s*(\[.*\])\s*;?\s*$", raw, re.S).group(1)
    items = json.loads(re.sub(r"(?m)^(\s*)([A-Za-z_]\w*):", r'\1"\2":', body))
    for item in items:
        item.setdefault("source", "fallback_cache")
    return items


def _filter_fallback_jobs(jobs: list[dict[str, Any]], keywords: str, location: str, work_mode: str, experience: str) -> list[dict[str, Any]]:
    kw = (keywords or "").strip().lower()
    loc = (location or "").strip().lower()
    wm = (work_mode or "").strip().lower()
    exp = (experience or "").strip().lower()
    hits = []
    for j in jobs:
        blob = f"{j.get('title','')} {j.get('company','')} {j.get('category','')} {' '.join(j.get('skills', []))} {j.get('summary','')}".lower()
        if kw and not any(tok in blob for tok in re.split(r"[\s,/]+", kw) if len(tok) >= 2):
            continue
        if loc and loc not in ("vietnam", "việt nam"):
            j_loc = (j.get("location") or "").lower()
            if "remote" in loc:
                if (j.get("workMode") or "").lower() != "remote" and "remote" not in j_loc:
                    continue
            elif loc not in j_loc and j_loc not in loc:
                continue
        if wm and (j.get("workMode") or "").lower() != wm:
            continue
        if exp and exp not in (j.get("experience") or "").lower():
            continue
        hits.append(j)
    return hits or jobs


def _map_linkedin_location(location: str) -> str:
    clean = (location or "").strip()
    if not clean:
        return "Vietnam"
    return LOCATION_MAP.get(clean.lower(), clean)


def fetch_linkedin_jobs(
    keywords: str = "",
    location: str = "Vietnam",
    work_mode: str = "",
    experience: str = "",
    start: int = 0,
    limit: int = 16,
    enrich_details: int = 4,
    force_refresh: bool = False,
) -> dict[str, Any]:
    """
    Gọi LinkedIn lấy thông tin việc làm mới nhất, có cache TTL và fallback an toàn.
    Trả về dict: { jobs, source, provider, query, total, fetchedAt, warning }.
    """
    user_kw = (keywords or "").strip()
    kw = user_kw or "Software Engineer"
    loc = (location or "Vietnam").strip() or "Vietnam"
    cache_key = (kw.lower(), loc.lower(), work_mode.lower(), experience.lower(), int(start), int(limit))
    now = time.time()

    if not force_refresh and cache_key in _SEARCH_CACHE:
        ts, cached = _SEARCH_CACHE[cache_key]
        if now - ts < _CACHE_TTL:
            return cached

    rapid_key = os.getenv("RAPIDAPI_KEY", "").strip()
    provider = os.getenv("LINKEDIN_PROVIDER", "").strip().lower()
    if not provider:
        provider = "jsearch" if rapid_key else "linkedin_guest"

    jobs: list[dict[str, Any]] = []
    error_reason = ""

    try:
        if provider == "jsearch" and rapid_key:
            q = f"{kw} in {_map_linkedin_location(loc)} via linkedin"
            r = httpx.get(
                JSEARCH_URL,
                params={"query": q, "page": str(max(1, start // 10 + 1)), "num_pages": "1"},
                headers={"X-RapidAPI-Key": rapid_key, "X-RapidAPI-Host": "jsearch.p.rapidapi.com"},
                timeout=15,
            )
            if r.status_code != 200:
                raise RuntimeError(f"JSearch HTTP {r.status_code}")
            jobs = parse_jsearch_response(r.json())
        elif provider == "fresh_linkedin" and rapid_key:
            params: dict[str, Any] = {"keyword": kw, "location": _map_linkedin_location(loc), "offset": start, "limit": limit}
            if work_mode.lower() in WORK_MODE_CODES:
                params["f_WT"] = WORK_MODE_CODES[work_mode.lower()]
            r = httpx.get(
                FRESH_LINKEDIN_URL,
                params=params,
                headers={"X-RapidAPI-Key": rapid_key, "X-RapidAPI-Host": "fresh-linkedin-scraper-api.p.rapidapi.com"},
                timeout=15,
            )
            if r.status_code != 200:
                raise RuntimeError(f"Fresh LinkedIn HTTP {r.status_code}")
            jobs = parse_fresh_linkedin_response(r.json())
        else:
            provider = "linkedin_guest"
            params = {"keywords": kw, "location": _map_linkedin_location(loc), "start": max(0, int(start))}
            if work_mode.lower() in WORK_MODE_CODES:
                params["f_WT"] = WORK_MODE_CODES[work_mode.lower()]
            if experience.lower() in EXPERIENCE_CODES:
                params["f_E"] = EXPERIENCE_CODES[experience.lower()]
            r = httpx.get(LINKEDIN_SEARCH_URL, params=params, headers=DEFAULT_HEADERS, timeout=12)
            if r.status_code != 200:
                raise RuntimeError(f"LinkedIn HTTP {r.status_code}")
            jobs = parse_linkedin_guest_cards(r.text)
            if jobs and enrich_details > 0:
                for idx in range(min(enrich_details, len(jobs))):
                    li_id = jobs[idx]["linkedinJobId"]
                    if not li_id.isdigit():
                        continue
                    try:
                        dr = httpx.get(LINKEDIN_DETAIL_URL.format(job_id=li_id), headers=DEFAULT_HEADERS, timeout=8)
                        if dr.status_code == 200:
                            jobs[idx] = parse_linkedin_job_detail(dr.text, jobs[idx])
                            _DETAIL_CACHE[jobs[idx]["id"]] = (now, jobs[idx])
                    except Exception:
                        pass
    except Exception as exc:
        error_reason = str(exc)

    if jobs:
        jobs = jobs[:limit]
        payload = {
            "jobs": jobs,
            "source": "linkedin_live",
            "provider": provider,
            "query": {"keywords": kw, "location": loc, "workMode": work_mode, "experience": experience},
            "total": len(jobs),
            "fetchedAt": datetime.now(timezone.utc).isoformat(),
            "warning": None,
        }
        _SEARCH_CACHE[cache_key] = (now, payload)
        return payload

    fallback = _filter_fallback_jobs(load_fallback_jobs(), user_kw, loc, work_mode, experience)[:limit]
    return {
        "jobs": fallback,
        "source": "fallback_cache",
        "provider": provider,
        "query": {"keywords": kw, "location": loc, "workMode": work_mode, "experience": experience},
        "total": len(fallback),
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
        "warning": (
            f"Không thể kết nối trực tiếp tới LinkedIn từ máy chủ hiện tại ({error_reason or 'không có kết quả'}). "
            "Đang hiển thị dữ liệu việc làm dự phòng."
        ),
    }


def fetch_linkedin_job_detail(job_id: str) -> dict[str, Any] | None:
    """Lấy chi tiết 1 tin tuyển dụng LinkedIn theo id (li-12345 hoặc 12345)."""
    clean_id = re.sub(r"^li-", "", (job_id or "").strip())
    cache_id = f"li-{clean_id}"
    now = time.time()
    if cache_id in _DETAIL_CACHE and now - _DETAIL_CACHE[cache_id][0] < _CACHE_TTL:
        return _DETAIL_CACHE[cache_id][1]
    if clean_id.isdigit():
        try:
            r = httpx.get(LINKEDIN_DETAIL_URL.format(job_id=clean_id), headers=DEFAULT_HEADERS, timeout=10)
            if r.status_code == 200:
                detail = parse_linkedin_job_detail(r.text, {"id": cache_id, "linkedinJobId": clean_id, "source": "linkedin"})
                _DETAIL_CACHE[cache_id] = (now, detail)
                return detail
        except Exception:
            pass
    for item in load_fallback_jobs():
        if item["id"] == job_id or item["id"] == cache_id:
            return item
    return None
