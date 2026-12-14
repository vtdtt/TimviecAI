// Áp luật an toàn, kiểm tra phạm vi tìm việc và chặn lạc đề trước khi gọi model (cùng rules.json với server Python).
import "./window-shim.js";
import "../public/data/rules.js";

const RULEBOOK = globalThis.window.CHAT_RULES;

export const norm = (t) =>
  String(t || "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "");

const wordMatch = (pattern, q) => new RegExp(`(?<![a-z0-9])(?:${pattern})(?![a-z0-9])`).test(q);

const EXTRA_CAREER_TERMS = [
  "react", "reactjs", "vue", "angular", "nextjs", "node", "nodejs", "nestjs", "typescript", "javascript",
  "python", "fastapi", "django", "java", "spring", "golang", "php", "ruby", "flutter", "kotlin", "swift",
  "docker", "kubernetes", "k8s", "aws", "azure", "gcp", "terraform", "ci/cd", "linux", "git",
  "sql", "mysql", "postgresql", "postgres", "mongodb", "redis", "kafka", "power bi", "powerbi", "tableau", "excel",
  "figma", "wireframe", "design system", "rest api", "graphql", "microservices", "playwright", "selenium", "postman",
  "siem", "owasp", "wireshark", "llm", "rag", "langchain", "agile", "scrum", "b2b", "saas", "crm", "seo", "ads",
  "fpt", "tiki", "momo", "base.vn", "vinai", "shopee", "zalopay", "ghtk", "coolmate", "misa", "viettel",
  "techcombank", "topdev", "kms", "vng", "google", "netflix", "samsung", "grab", "lazada", "microsoft", "amazon", "meta"
];

function isGreetingOrThanks(q) {
  return (
    /^(xin )?(chao|hello|hi|hey|alo)( ban| ad| bot| oi| a)?[ !.,]*$/.test(q) ||
    /^(ok |oke |vang |da )?(cam on|thank|thanks|tks)( ban| ad| nhe| nha| nhieu| a)*[ !.,]*$/.test(q) ||
    /^(ban la ai|ban lam duoc gi|giup duoc gi)/.test(q)
  );
}

export function isRelatedToCareer(q, jobs = []) {
  if (!q) return false;
  if (wordMatch(RULEBOOK.in_scope, q) || wordMatch(RULEBOOK.strong, q)) return true;
  if (EXTRA_CAREER_TERMS.some((term) => wordMatch(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), q))) {
    return true;
  }
  if (Array.isArray(jobs)) {
    for (const job of jobs) {
      const skills = Array.isArray(job?.skills) ? job.skills : [];
      for (const s of skills) {
        const ns = norm(s).trim();
        if (ns.length >= 2 && wordMatch(ns.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), q)) return true;
      }
      const company = norm(job?.company || "").trim();
      if (company.length >= 3 && wordMatch(company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), q)) return true;
    }
  }
  return false;
}

/**
 * Câu trả lời cố định nếu vi phạm an toàn hoặc ngoài phạm vi tìm việc, ngược lại null.
 * Hỗ trợ gọi guardReply(message) hoặc guardReply(message, { history, mode, jobs, interviewActive }).
 */
export function guardReply(message, options = {}) {
  const q = norm(message).trim();
  if (!q) return RULEBOOK.replies.out_of_scope;

  for (const rule of RULEBOOK.safety) {
    if (wordMatch(rule.pattern, q)) return rule.reply;
  }
  if (wordMatch(RULEBOOK.off_topic, q) && !wordMatch(RULEBOOK.strong, q)) {
    return RULEBOOK.replies.out_of_scope;
  }

  if (isGreetingOrThanks(q)) return null;
  if (options.mode === "interview" || options.interviewActive) return null;

  const jobs = options.jobs || [];
  if (isRelatedToCareer(q, jobs)) return null;

  const history = Array.isArray(options.history) ? options.history : [];
  if (history.length > 0 && q.length <= 60 && new RegExp(RULEBOOK.follow_up).test(q)) {
    const prevUsers = history.filter((m) => m?.role === "user").map((m) => norm(m?.text || m?.content || "").trim());
    const prev = prevUsers[prevUsers.length - 1];
    if (prev && isRelatedToCareer(prev, jobs)) return null;
  }

  return RULEBOOK.replies.out_of_scope;
}
