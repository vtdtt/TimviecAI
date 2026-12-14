import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient  # noqa: E402

import backend.server as srv  # noqa: E402

client = TestClient(srv.app)


class Server(unittest.TestCase):
    def test_health(self):
        data = client.get("/health").json()
        self.assertEqual(data["jobs_loaded"], len(srv.bot.jobs))
        self.assertIn("model", data)

    def test_chat(self):
        r = client.post("/v1/chat/completions",
                        json={"messages": [{"role": "user", "content": "Lương DevOps ở VNG"}]})
        self.assertEqual(r.status_code, 200)
        self.assertIn("26 - 45", r.json()["choices"][0]["message"]["content"])
        self.assertEqual(r.json()["source"], "filter")

    def test_web_chat_blocks_offtopic(self):
        r = client.post("/api/chat", json={"userMessage": "thủ đô nước Pháp là gì"})
        self.assertEqual(r.status_code, 200)
        self.assertIn("ngoài chuyên môn", r.json()["content"])
        self.assertEqual(r.json()["providerUsed"], "none:scope")

    def test_api_jobs_syncs_assistant(self):
        sample = {
            "jobs": [{
                "id": "li-777",
                "linkedinJobId": "777",
                "linkedinUrl": "https://www.linkedin.com/jobs/view/777",
                "source": "linkedin",
                "title": "LinkedIn AI Architect",
                "company": "LinkedInDemoCorp",
                "companyLogo": "LD",
                "category": "Data & AI",
                "location": "Hà Nội",
                "workMode": "Hybrid",
                "experience": "Senior",
                "minYears": 4,
                "salaryText": "Thỏa thuận (LinkedIn)",
                "salaryMin": 0,
                "salaryMax": 0,
                "postedDaysAgo": 1,
                "deadline": "Đang tuyển (LinkedIn)",
                "skills": ["Python", "LLM"],
                "summary": "AI Architect",
                "description": ["Build AI"],
                "requirements": ["4+ years"],
                "benefits": ["Hybrid"],
            }],
            "source": "linkedin_live",
            "provider": "linkedin_guest",
            "total": 1,
            "warning": None,
        }
        original_jobs = list(srv.bot.jobs)
        try:
            with patch.object(srv, "fetch_linkedin_jobs", return_value=sample):
                r = client.get("/api/jobs?keywords=AI&location=Vietnam")
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.json()["source"], "linkedin_live")
            self.assertIn("li-777", srv.bot.by_id)
        finally:
            srv.bot.update_jobs(original_jobs)

    def test_latest_gemini_and_openai_models(self):
        class FakeResp:
            def __init__(self, body):
                self.status_code = 200
                self._body = body

            def json(self):
                return self._body

        captured = []

        def fake_post(url, **kwargs):
            captured.append((url, kwargs.get("json")))
            if "generateContent" in url:
                return FakeResp({"candidates": [{"content": {"parts": [{"text": "ok-gemini"}]}}]})
            return FakeResp({"choices": [{"message": {"content": "ok-openai"}}]})

        with patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}, clear=False), \
             patch.object(srv.httpx, "post", side_effect=fake_post):
            out = srv.gemini_llm([{"role": "system", "content": "sys"}, {"role": "user", "content": "hi"}])
        self.assertEqual(out, "ok-gemini")
        self.assertIn("gemini-4-hydrogen:generateContent", captured[0][0])
        self.assertEqual(captured[0][1]["generationConfig"]["thinkingConfig"]["thinkingLevel"], "low")

        captured.clear()
        with patch.dict(os.environ, {"OPENAI_API_KEY": "test-key"}, clear=False), \
             patch.object(srv.httpx, "post", side_effect=fake_post):
            out2 = srv.openai_llm([{"role": "system", "content": "sys"}, {"role": "user", "content": "hi"}])
        self.assertEqual(out2, "ok-openai")
        self.assertEqual(captured[0][1]["model"], "gpt-6.3-astra")
        self.assertNotIn("temperature", captured[0][1])

    def test_rejects_bad_input(self):
        self.assertEqual(client.post("/v1/chat/completions", json={"messages": []}).status_code, 422)


if __name__ == "__main__":
    unittest.main()
