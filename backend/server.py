"""
Server OpenAI-compatible & LinkedIn Jobs API cho TimViec, chạy trợ lý lai trong assistant.py.

    uvicorn backend.server:app --port 8000

Biến môi trường:
    MODEL_MODE        none (mặc định, không cần model) | lora | ollama | gemini | openai
    BASE_MODEL        mặc định Qwen/Qwen2.5-3B-Instruct
    LORA_ADAPTER_PATH mặc định ai-training/outputs/lora-v2
    OLLAMA_MODEL      mặc định qwen2.5:3b
    GEMINI_API_KEY    dùng khi MODEL_MODE=gemini (GEMINI_MODEL mặc định: gemini-4-hydrogen)
    OPENAI_API_KEY    dùng khi MODEL_MODE=openai (OPENAI_MODEL mặc định: gpt-6.3-astra)
    RAPIDAPI_KEY      tùy chọn dùng JSearch / Fresh LinkedIn API cho /api/jobs
"""
import os
import re
import sys
import threading
from pathlib import Path
from typing import Any, Literal

import httpx
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from dotenv import load_dotenv

load_dotenv()
HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
from assistant import Assistant  # noqa: E402
from linkedin_jobs import fetch_linkedin_job_detail, fetch_linkedin_jobs  # noqa: E402

MODEL_MODE = os.getenv("MODEL_MODE", "none").lower()
BASE_MODEL = os.getenv("BASE_MODEL", "Qwen/Qwen2.5-3B-Instruct")
ADAPTER = Path(os.getenv("LORA_ADAPTER_PATH", str(ROOT / "ai-training" / "outputs" / "lora-v2")))
_lock = threading.Lock()  # một GPU chỉ sinh một câu trả lời tại một thời điểm
_bundle: dict = {}


def lora_llm(messages: list[dict]) -> str:
    import torch

    with _lock:
        if not _bundle:
            from peft import PeftModel
            from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig

            if not ADAPTER.exists():
                raise HTTPException(503, f"Không tìm thấy adapter tại {ADAPTER}")
            bnb = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4",
                                     bnb_4bit_compute_dtype=torch.float16)
            base = AutoModelForCausalLM.from_pretrained(BASE_MODEL, quantization_config=bnb, device_map="auto")
            _bundle["tok"] = AutoTokenizer.from_pretrained(BASE_MODEL)
            _bundle["model"] = PeftModel.from_pretrained(base, str(ADAPTER)).eval()
        tok, model = _bundle["tok"], _bundle["model"]
        x = tok.apply_chat_template(messages, add_generation_prompt=True, return_tensors="pt",
                                    return_dict=True).to(model.device)
        with torch.no_grad():
            y = model.generate(**x, max_new_tokens=500, do_sample=False)
        return tok.decode(y[0][x["input_ids"].shape[1]:], skip_special_tokens=True).strip()


def ollama_llm(messages: list[dict]) -> str:
    r = httpx.post(os.getenv("OLLAMA_URL", "http://localhost:11434/api/chat"), timeout=180,
                   json={"model": os.getenv("OLLAMA_MODEL", "qwen2.5:3b"), "messages": messages, "stream": False})
    if r.status_code != 200:
        raise HTTPException(502, f"Ollama lỗi {r.status_code}")
    return r.json()["message"]["content"]


def _gemini_generation_config(model: str) -> dict[str, Any]:
    if re.match(r"^gemini-[3-9]", model):
        return {"maxOutputTokens": 4096, "thinkingConfig": {"thinkingLevel": "low"}}
    return {"temperature": 0.7, "maxOutputTokens": 1200}


def gemini_llm(messages: list[dict]) -> str:
    model = os.getenv("GEMINI_MODEL", "gemini-4-hydrogen").strip() or "gemini-4-hydrogen"
    key = os.getenv("GEMINI_API_KEY", "").strip()
    if not key:
        raise HTTPException(503, "Thiếu GEMINI_API_KEY")

    hosts = [
        "https://generativelanguage.googleapis.com/v1beta",
        "https://aiplatform.googleapis.com/v1/publishers/google",
    ]
    if key.startswith("AQ."):
        hosts.reverse()

    contents = [
        {"role": "model" if m["role"] == "assistant" else "user", "parts": [{"text": m["content"]}]}
        for m in messages if m["role"] != "system"
    ]
    while contents and contents[0]["role"] == "model":
        contents.pop(0)

    system_text = "\n\n".join(m["content"] for m in messages if m["role"] == "system").strip()
    payload: dict[str, Any] = {
        "contents": contents,
        "generationConfig": _gemini_generation_config(model),
    }
    if system_text:
        payload["systemInstruction"] = {"parts": [{"text": system_text}]}

    r = None
    for host in hosts:
        r = httpx.post(
            f"{host}/models/{model}:generateContent",
            headers={"x-goog-api-key": key},
            timeout=120,
            json=payload,
        )
        if r.status_code == 200 or r.status_code not in (400, 401, 403, 404):
            break
    if r is None or r.status_code != 200:
        raise HTTPException(502, f"Gemini lỗi {r.status_code if r else 500}")
    parts = r.json()["candidates"][0]["content"]["parts"]
    return "".join(p.get("text", "") for p in parts if not p.get("thought"))


def openai_llm(messages: list[dict]) -> str:
    model = os.getenv("OPENAI_MODEL", "gpt-6.3-astra").strip() or "gpt-6.3-astra"
    key = os.getenv("OPENAI_API_KEY", "").strip()
    if not key:
        raise HTTPException(503, "Thiếu OPENAI_API_KEY")
    base = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    body: dict[str, Any] = {"model": model, "messages": messages}
    if not re.match(r"^(gpt-[56]|o\d)", model):
        body["temperature"] = 0.7
    r = httpx.post(
        f"{base}/chat/completions",
        headers={"Authorization": f"Bearer {key}"},
        timeout=120,
        json=body,
    )
    if r.status_code != 200:
        raise HTTPException(502, f"OpenAI lỗi {r.status_code}")
    return r.json()["choices"][0]["message"]["content"]


LLMS = {"none": None, "lora": lora_llm, "ollama": ollama_llm, "gemini": gemini_llm, "openai": openai_llm}
if MODEL_MODE not in LLMS:
    raise SystemExit(f"MODEL_MODE không hợp lệ: {MODEL_MODE}")
bot = Assistant(llm=LLMS[MODEL_MODE])

app = FastAPI(title="TimViec AI & LinkedIn Jobs Server", version="3.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "null",
        "https://timviecai.onrender.com",
    ],
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


class Message(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str = Field(max_length=20000)


class ChatRequest(BaseModel):
    model: str | None = None
    messages: list[Message] = Field(min_length=1, max_length=30)


class WebChatRequest(BaseModel):
    mode: str = "general"
    cv: dict[str, Any] = Field(default_factory=dict)
    history: list[dict[str, Any]] = Field(default_factory=list)
    userMessage: str = Field(min_length=1, max_length=4000)


@app.get("/health")
def health():
    active_model = {
        "gemini": os.getenv("GEMINI_MODEL", "gemini-4-hydrogen"),
        "openai": os.getenv("OPENAI_MODEL", "gpt-6.3-astra"),
        "ollama": os.getenv("OLLAMA_MODEL", "qwen2.5:3b"),
        "lora": BASE_MODEL,
    }.get(MODEL_MODE, "none")
    return {"status": "ok", "mode": MODEL_MODE, "model": active_model,
            "jobs_loaded": len(bot.jobs), "adapter_exists": ADAPTER.exists()}


@app.get("/api/jobs")
def get_jobs(
    keywords: str = Query(default="", max_length=120),
    location: str = Query(default="Vietnam", max_length=120),
    workMode: str = Query(default="", max_length=30),
    experience: str = Query(default="", max_length=40),
    start: int = Query(default=0, ge=0, le=200),
    limit: int = Query(default=16, ge=1, le=25),
    refresh: bool = Query(default=False),
    jobId: str = Query(default="", max_length=64),
):
    if jobId:
        detail = fetch_linkedin_job_detail(jobId)
        if not detail:
            raise HTTPException(404, "Không tìm thấy việc làm")
        return {"job": detail, "source": "linkedin_live" if detail.get("source") == "linkedin" else "fallback_cache"}
    result = fetch_linkedin_jobs(
        keywords=keywords,
        location=location,
        work_mode=workMode,
        experience=experience,
        start=start,
        limit=limit,
        force_refresh=refresh,
    )
    if result.get("jobs"):
        bot.update_jobs(result["jobs"])
    return result


@app.get("/api/jobs/{job_id}")
def get_job_detail(job_id: str):
    detail = fetch_linkedin_job_detail(job_id)
    if not detail:
        raise HTTPException(404, "Không tìm thấy việc làm")
    return {"job": detail, "source": "linkedin_live" if detail.get("source") == "linkedin" else "fallback_cache"}


@app.get("/api/chat")
def web_chat_status():
    return {"configured": MODEL_MODE != "none", "provider": MODEL_MODE if MODEL_MODE != "none" else None}


@app.post("/api/chat")
def web_chat(req: WebChatRequest):
    cv = req.cv or {}
    profile = "\n".join([
        f"- Vị trí mục tiêu: {cv.get('title') or 'Chưa cập nhật'}",
        f"- Kinh nghiệm: {cv.get('experienceYears') or 0} năm",
        f"- Kỹ năng: {cv.get('skills') or 'Chưa cập nhật'}",
        f"- Địa điểm: {cv.get('location') or 'Chưa cập nhật'}",
    ])
    system = f"CHẾ ĐỘ HIỆN TẠI: {req.mode}\nHỒ SƠ:\n{profile}"
    messages = [{"role": "system", "content": system}]
    for m in req.history[-10:]:
        text = str(m.get("text") or "").strip()
        if text:
            messages.append({"role": "assistant" if m.get("role") == "assistant" else "user", "content": text[:2000]})
    messages.append({"role": "user", "content": req.userMessage})
    result = bot.answer(messages)
    return {"content": result["text"], "providerUsed": f"{MODEL_MODE}:{result['source']}"}


@app.post("/v1/chat/completions")
def chat_completions(req: ChatRequest):  # def thường: FastAPI chạy trong threadpool, không chặn nhau
    result = bot.answer([m.model_dump() for m in req.messages])
    return {
        "id": "chatcmpl-timviec", "object": "chat.completion", "model": MODEL_MODE, "source": result["source"],
        "choices": [{"index": 0, "finish_reason": "stop",
                     "message": {"role": "assistant", "content": result["text"]}}],
    }


PUBLIC_DIR = ROOT / "public"
if PUBLIC_DIR.exists():
    app.mount("/", StaticFiles(directory=str(PUBLIC_DIR), html=True), name="public")
