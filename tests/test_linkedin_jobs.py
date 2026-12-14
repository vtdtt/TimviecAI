"""Kiểm thử dịch vụ lấy việc làm từ LinkedIn và tích hợp Assistant động."""
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import linkedin_jobs  # noqa: E402
from assistant import Assistant  # noqa: E402


SAMPLE_LINKEDIN_HTML = """
<ul>
  <li>
    <div class="base-card" data-entity-urn="urn:li:jobPosting:4434752667">
      <a class="base-card__full-link" href="https://www.linkedin.com/jobs/view/frontend-react-developer-at-fpt-software-4434752667?trk=public_jobs"></a>
      <div class="base-search-card__info">
        <h3 class="base-search-card__title">Senior Frontend Developer (React / TypeScript)</h3>
        <h4 class="base-search-card__subtitle"><a class="hidden-nested-link">FPT Software</a></h4>
        <div class="base-search-card__metadata">
          <span class="job-search-card__location">Hanoi, Vietnam</span>
          <time class="job-search-card__listdate" datetime="2026-12-12">2 days ago</time>
        </div>
      </div>
    </div>
  </li>
  <li>
    <div class="base-card" data-entity-urn="urn:li:jobPosting:4434759999">
      <a class="base-card__full-link" href="https://www.linkedin.com/jobs/view/python-backend-remote-4434759999"></a>
      <div class="base-search-card__info">
        <h3 class="base-search-card__title">Backend Python Engineer (Remote)</h3>
        <h4 class="base-search-card__subtitle">VNG Digital</h4>
        <div class="base-search-card__metadata">
          <span class="job-search-card__location">Ho Chi Minh City, Vietnam</span>
          <time class="job-search-card__listdate" datetime="2026-12-13">1 day ago</time>
        </div>
      </div>
    </div>
  </li>
</ul>
"""

SAMPLE_DETAIL_HTML = """
<div class="show-more-less-html__markup">
  <p>Build scalable web apps with React, TypeScript, Next.js and Docker.</p>
  <ul>
    <li>Yêu cầu 4 năm kinh nghiệm React và TypeScript.</li>
    <li>Quyền lợi: Hybrid linh hoạt, thưởng tháng 13, bảo hiểm cao cấp.</li>
  </ul>
</div>
<ul class="description__job-criteria-list">
  <li class="description__job-criteria-item">
    <h3>Seniority level</h3>
    <span class="description__job-criteria-text">Mid-Senior level</span>
  </li>
</ul>
"""


class LinkedInParsersTest(unittest.TestCase):
    def test_parse_guest_cards(self):
        jobs = linkedin_jobs.parse_linkedin_guest_cards(SAMPLE_LINKEDIN_HTML)
        self.assertEqual(len(jobs), 2)
        self.assertEqual(jobs[0]["id"], "li-4434752667")
        self.assertEqual(jobs[0]["source"], "linkedin")
        self.assertEqual(jobs[0]["location"], "Hà Nội")
        self.assertEqual(jobs[0]["company"], "FPT Software")
        self.assertIn("React", jobs[0]["skills"])
        self.assertIn("https://www.linkedin.com/jobs/view/", jobs[0]["linkedinUrl"])
        self.assertEqual(jobs[1]["workMode"], "Remote")
        self.assertEqual(jobs[1]["location"], "TP. Hồ Chí Minh")

    def test_parse_job_detail(self):
        base = linkedin_jobs.parse_linkedin_guest_cards(SAMPLE_LINKEDIN_HTML)[0]
        enriched = linkedin_jobs.parse_linkedin_job_detail(SAMPLE_DETAIL_HTML, base)
        self.assertIn("Next.js", enriched["skills"])
        self.assertIn("Docker", enriched["skills"])
        self.assertEqual(enriched["experience"], "Senior")
        self.assertEqual(enriched["minYears"], 4)
        self.assertTrue(any("4 năm" in r for r in enriched["requirements"]))

    def test_parse_jsearch_and_fresh_linkedin(self):
        js = linkedin_jobs.parse_jsearch_response({
            "data": [{
                "job_id": "abc123",
                "job_title": "AI Engineer",
                "employer_name": "VinTech",
                "job_city": "Hanoi",
                "job_country": "Vietnam",
                "job_is_remote": False,
                "job_apply_link": "https://www.linkedin.com/jobs/view/123",
                "job_description": "Work with Python, LLM and RAG. Lương 30 - 50 triệu.",
            }]
        })
        self.assertEqual(len(js), 1)
        self.assertEqual(js[0]["location"], "Hà Nội")
        self.assertIn("Python", js[0]["skills"])
        self.assertEqual(js[0]["salaryMax"], 50)

        fl = linkedin_jobs.parse_fresh_linkedin_response({
            "data": [{
                "id": "998877",
                "title": "DevOps Engineer",
                "company": {"name": "CloudVN"},
                "location": "Da Nang, Vietnam",
                "workplace_type": "Hybrid",
                "description": "<p>Kubernetes, Docker, AWS</p>",
            }]
        })
        self.assertEqual(fl[0]["id"], "li-998877")
        self.assertEqual(fl[0]["location"], "Đà Nẵng")
        self.assertIn("Kubernetes", fl[0]["skills"])


class LinkedInFetchAndAssistantTest(unittest.TestCase):
    def setUp(self):
        linkedin_jobs._SEARCH_CACHE.clear()
        linkedin_jobs._DETAIL_CACHE.clear()

    def test_fetch_linkedin_live_mock(self):
        class FakeResp:
            def __init__(self, status_code, text):
                self.status_code = status_code
                self.text = text

        def fake_get(url, **kwargs):
            if "seeMoreJobPostings" in url:
                return FakeResp(200, SAMPLE_LINKEDIN_HTML)
            return FakeResp(200, SAMPLE_DETAIL_HTML)

        with patch.object(linkedin_jobs.httpx, "get", side_effect=fake_get):
            res = linkedin_jobs.fetch_linkedin_jobs(keywords="React", location="Hà Nội", force_refresh=True)
        self.assertEqual(res["source"], "linkedin_live")
        self.assertEqual(res["provider"], "linkedin_guest")
        self.assertEqual(len(res["jobs"]), 2)
        self.assertEqual(res["jobs"][0]["id"], "li-4434752667")

    def test_fetch_linkedin_fallback_on_error(self):
        with patch.object(linkedin_jobs.httpx, "get", side_effect=RuntimeError("network down")):
            res = linkedin_jobs.fetch_linkedin_jobs(keywords="React", location="Hà Nội", force_refresh=True)
        self.assertEqual(res["source"], "fallback_cache")
        self.assertTrue(res["warning"])
        self.assertTrue(len(res["jobs"]) >= 1)

    def test_assistant_with_linkedin_jobs_and_strict_scope(self):
        li_jobs = linkedin_jobs.parse_linkedin_guest_cards(SAMPLE_LINKEDIN_HTML)
        called = []
        bot = Assistant(llm=lambda msgs: called.append(msgs) or "Tư vấn nghề nghiệp chi tiết", jobs=li_jobs)

        # Tìm việc React ở Hà Nội trên danh sách LinkedIn
        r = bot.answer([{"role": "user", "content": "tìm việc React ở Hà Nội"}])
        self.assertEqual(r["source"], "filter")
        self.assertIn("[JOBS:li-4434752667]", r["text"])

        # Hỏi đích danh công ty LinkedIn
        r2 = bot.answer([{"role": "user", "content": "yêu cầu của công việc ở FPT Software"}])
        self.assertEqual(r2["source"], "filter")
        self.assertIn("linkedin.com/jobs/view/", r2["text"])

        # Câu hỏi mở đúng trọng tâm nghề nghiệp -> gọi model mới nhất (và có danh sách LinkedIn trong system)
        r3 = bot.answer([{"role": "user", "content": "Mình bị burnout khi làm remote, làm sao lấy lại động lực và tìm việc mới?"}])
        self.assertEqual(r3["source"], "llm")
        self.assertEqual(len(called), 1)
        self.assertIn("li-4434752667", called[0][0]["content"])

        # Câu hỏi ngoài trọng tâm tìm việc -> chặn ngay, không gọi LLM
        before = len(called)
        for off_q in [
            "thủ đô nước Pháp là gì",
            "1+1 bằng mấy",
            "hướng dẫn mình mua laptop gaming",
            "cách nấu bún bò Huế",
            "tóm tắt sách Đắc Nhân Tâm",
        ]:
            blocked = bot.answer([{"role": "user", "content": off_q}])
            self.assertEqual(blocked["source"], "scope", off_q)
        self.assertEqual(len(called), before)


if __name__ == "__main__":
    unittest.main()
