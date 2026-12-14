// Cloudflare Pages Function: /api/chat. Biến môi trường: GEMINI_API_KEY hoặc OPENAI_API_KEY, tùy chọn AI_PROVIDER, AI_MODEL.
import { handleChat } from "../../shared/chat-core.js";

export async function onRequest({ request, env }) {
  const [status, data] = await handleChat({
    method: request.method,
    rawBody: request.method === "POST" ? await request.text() : "",
    env,
    ip: request.headers.get("CF-Connecting-IP")
  });
  return Response.json(data, { status });
}
