// Netlify Function: /api/chat (redirect trong netlify.toml). Biến môi trường giống bản Cloudflare.
import { handleChat } from "../../shared/chat-core.js";

export async function handler(event) {
  const [statusCode, data] = await handleChat({
    method: event.httpMethod,
    rawBody: event.body || "",
    env: process.env,
    ip: event.headers?.["x-nf-client-connection-ip"]
  });
  return { statusCode, headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify(data) };
}
