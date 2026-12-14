// Netlify Function: /api/jobs (redirect trong netlify.toml) — gọi dữ liệu việc làm từ LinkedIn.
import { handleJobs } from "../../shared/linkedin-jobs.js";

export async function handler(event) {
  const [statusCode, data] = await handleJobs({
    method: event.httpMethod,
    query: event.queryStringParameters || {},
    env: process.env
  });
  return {
    statusCode,
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(data)
  };
}
