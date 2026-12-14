// Cloudflare Pages Function: /api/jobs — gọi dữ liệu việc làm từ LinkedIn.
import { handleJobs } from "../../shared/linkedin-jobs.js";

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const query = Object.fromEntries(url.searchParams.entries());
  const [status, data] = await handleJobs({
    method: request.method,
    query,
    env
  });
  return Response.json(data, { status });
}
