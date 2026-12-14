// Dịch vụ gọi & chuẩn hóa việc làm từ LinkedIn cho Cloudflare Pages và Netlify Functions.
import "./window-shim.js";
import "../public/data/jobs.js";

const FALLBACK_JOBS = (globalThis.window?.JOBS_DATA || []).map((j) => ({ ...j, source: j.source || "fallback_cache" }));

const LINKEDIN_SEARCH_URL = "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search";
const LINKEDIN_DETAIL_URL = "https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/";
const JSEARCH_URL = "https://jsearch.p.rapidapi.com/search";
const FRESH_LINKEDIN_URL = "https://fresh-linkedin-scraper-api.p.rapidapi.com/api/v1/job/search";

const DEFAULT_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7"
};

const KNOWN_SKILLS = [
  "React", "TypeScript", "JavaScript", "Next.js", "Vue", "Angular", "HTML", "CSS", "Tailwind CSS",
  "Node.js", "NestJS", "Python", "FastAPI", "Django", "Java", "Spring Boot", "Golang", "Go", "C#", ".NET",
  "PHP", "Ruby", "Flutter", "React Native", "Swift", "Kotlin", "REST API", "GraphQL", "Microservices",
  "SQL", "PostgreSQL", "MySQL", "MongoDB", "Redis", "Kafka", "Docker", "Kubernetes", "AWS", "Azure", "GCP",
  "Terraform", "CI/CD", "Linux", "Git", "Figma", "UI/UX", "Design System", "Wireframe", "User Research",
  "SEO", "Google Ads", "Facebook Ads", "Google Analytics", "Content Marketing", "Copywriting", "TikTok",
  "B2B Sales", "CRM", "SaaS", "Business Analysis", "SRS", "Agile", "Scrum", "Excel", "Power BI", "Tableau",
  "Data Visualization", "LLM", "RAG", "LangChain", "Vector DB", "Machine Learning", "PyTorch",
  "Cybersecurity", "An ninh mạng", "SOC", "SIEM", "Pentest", "OWASP", "Wireshark",
  "QA/QC", "Playwright", "Selenium", "Postman", "API Testing", "Tuyển dụng IT", "Sourcing", "LinkedIn"
];

const LOCATION_MAP = {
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
  vietnam: "Vietnam"
};

const WORK_MODE_CODES = { onsite: "1", remote: "2", hybrid: "3" };
const EXPERIENCE_CODES = { "intern / fresher": "1,2", intern: "1", fresher: "2", junior: "2,3", middle: "3,4", senior: "4" };

const SEARCH_CACHE = new Map();
const DETAIL_CACHE = new Map();
let LATEST_JOBS = [];
const CACHE_TTL_MS = 10 * 60 * 1000;

function decodeHtml(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function stripTags(raw) {
  return decodeHtml(
    String(raw || "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/?(?:p|div|li|ul|ol|h[1-6]|tr)[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .split(/\r?\n/)
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

function companyLogo(company) {
  const words = String(company || "").split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (!words.length) return "LI";
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words.slice(0, 3).map((w) => w[0].toUpperCase()).join("");
}

function normalizeLocation(rawLoc) {
  const low = String(rawLoc || "").toLowerCase();
  if (/(hanoi|ha noi|hà nội)/.test(low)) return "Hà Nội";
  if (/(ho chi minh|hồ chí minh|saigon|sài gòn|hcm)/.test(low)) return "TP. Hồ Chí Minh";
  if (/(da nang|đà nẵng)/.test(low)) return "Đà Nẵng";
  if (low.includes("remote")) return "Remote";
  return String(rawLoc || "").replace(/,\s*Vietnam$/i, "").trim() || "Việt Nam";
}

function inferWorkMode(title, location, text = "") {
  const blob = `${title} ${location} ${text}`.toLowerCase();
  if (/(remote|từ xa|work from home|wfh)/.test(blob)) return "Remote";
  if (blob.includes("hybrid")) return "Hybrid";
  return "Onsite";
}

function inferExperience(title, seniority = "", text = "") {
  const blob = `${title} ${seniority}`.toLowerCase();
  if (/(intern|fresher|thực tập|entry level|internship)/.test(blob)) return ["Intern / Fresher", 0];
  if (/(senior|lead|principal|staff|mid-senior|trưởng nhóm)/.test(blob)) return ["Senior", 4];
  if (blob.includes("junior")) return ["Junior", 1];
  if (blob.includes("middle") || blob.includes("associate")) return ["Middle", 2];
  const m = String(text).toLowerCase().match(/(\d+)\s*\+?\s*(?:years?|năm)/);
  if (m) {
    const yrs = Number(m[1]);
    if (yrs >= 4) return ["Senior", yrs];
    if (yrs >= 2) return ["Middle", yrs];
    if (yrs === 1) return ["Junior", 1];
  }
  return ["Middle", 2];
}

function inferCategory(title, skills) {
  const blob = `${title} ${skills.join(" ")}`.toLowerCase();
  if (/(data|ai |ai\/|llm|machine learning|analyst|\bbi\b|rag)/.test(blob)) return "Data & AI";
  if (/(ui\/ux|\bux\b|ui |figma|designer|design)/.test(blob)) return "Thiết kế - UI/UX";
  if (/(marketing|seo|content|social|ads|brand)/.test(blob)) return "Marketing - Truyền thông";
  if (/(sales|business development|kinh doanh|account)/.test(blob)) return "Kinh doanh - Sales";
  if (/(\bhr\b|recruiter|talent|tuyển dụng|nhân sự|kế toán|finance)/.test(blob)) return "Tài chính - Nhân sự";
  return "IT - Phần mềm";
}

function extractSkills(text) {
  const low = ` ${String(text || "").toLowerCase()} `;
  const found = [];
  for (const skill of KNOWN_SKILLS) {
    const escaped = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`).test(low) && !found.includes(skill)) {
      found.push(skill);
    }
  }
  return found.length ? found.slice(0, 8) : ["LinkedIn", "Chuyên môn"];
}

function parseSalary(text) {
  if (!text) return ["Thỏa thuận (LinkedIn)", 0, 0];
  const vn = String(text).match(/(\d{1,3})\s*[-–~]\s*(\d{1,3})\s*(?:triệu|tr|trieu|m\b)/i);
  if (vn) {
    const lo = Number(vn[1]), hi = Number(vn[2]);
    return [`${lo} - ${hi} triệu`, lo, hi];
  }
  const usd = String(text).match(/\$\s*([\d,]+)\s*[-–]\s*\$?\s*([\d,]+)/);
  if (usd) {
    const lo = Number(usd[1].replace(/,/g, ""));
    const hi = Number(usd[2].replace(/,/g, ""));
    if (hi <= 15000) {
      const loM = Math.max(1, Math.round((lo * 25) / 1000));
      const hiM = Math.max(loM, Math.round((hi * 25) / 1000));
      return [`$${lo.toLocaleString()} - $${hi.toLocaleString()} (~${loM} - ${hiM} triệu)`, loM, hiM];
    }
    return [`$${lo.toLocaleString()} - $${hi.toLocaleString()}/năm`, 0, 0];
  }
  return ["Thỏa thuận (LinkedIn)", 0, 0];
}

function daysAgo(postedAt) {
  if (!postedAt) return 1;
  const dt = Date.parse(postedAt.slice(0, 10));
  if (Number.isNaN(dt)) return 1;
  return Math.max(0, Math.floor((Date.now() - dt) / 86400000));
}

export function parseLinkedInGuestCards(htmlText) {
  const cards = String(htmlText || "").match(/<li\b[^>]*>[\s\S]*?<\/li>/gi) || [];
  const jobs = [];
  const seen = new Set();

  for (const card of cards) {
    const urnMatch = card.match(/data-entity-urn=["']urn:li:jobPosting:(\d+)["']/i);
    let linkMatch = card.match(/<a[^>]*class=["'][^"']*base-card__full-link[^"']*["'][^>]*href=["']([^"']+)["']/i);
    if (!linkMatch) linkMatch = card.match(/href=["'](https:\/\/[^"']*linkedin\.com\/jobs\/view\/[^"']+)["']/i);

    const rawUrl = linkMatch ? decodeHtml(linkMatch[1]).split("?")[0] : "";
    let jobId = urnMatch ? urnMatch[1] : "";
    if (!jobId && rawUrl) {
      const idM = rawUrl.match(/-(\d+)(?:\/?$)/);
      if (idM) jobId = idM[1];
    }

    const titleM = card.match(/<h3[^>]*base-search-card__title[^>]*>([\s\S]*?)<\/h3>/i);
    const compM = card.match(/<h4[^>]*base-search-card__subtitle[^>]*>([\s\S]*?)<\/h4>/i);
    const locM = card.match(/<span[^>]*job-search-card__location[^>]*>([\s\S]*?)<\/span>/i);
    const timeM = card.match(/<time[^>]*datetime=["']([^"']+)["'][^>]*>/i);
    const salaryM = card.match(/<span[^>]*job-search-card__salary-info[^>]*>([\s\S]*?)<\/span>/i);

    const title = titleM ? stripTags(titleM[1]) : "";
    const company = compM ? stripTags(compM[1]) : "";
    if (!title || !company) continue;

    const liId = jobId || `anon-${jobs.length + 1}`;
    if (seen.has(liId)) continue;
    seen.add(liId);

    const rawLoc = locM ? stripTags(locM[1]) : "Vietnam";
    const postedAt = timeM ? timeM[1].trim() : new Date().toISOString().slice(0, 10);
    const [salaryText, salaryMin, salaryMax] = parseSalary(salaryM ? stripTags(salaryM[1]) : "");
    const skills = extractSkills(title);
    const [experience, minYears] = inferExperience(title);
    const linkedinUrl = rawUrl || (jobId ? `https://www.linkedin.com/jobs/view/${jobId}` : "https://www.linkedin.com/jobs/");

    jobs.push({
      id: `li-${liId}`,
      linkedinJobId: liId,
      linkedinUrl,
      source: "linkedin",
      title,
      company,
      companyLogo: companyLogo(company),
      category: inferCategory(title, skills),
      location: normalizeLocation(rawLoc),
      workMode: inferWorkMode(title, rawLoc),
      experience,
      minYears,
      salaryText,
      salaryMin,
      salaryMax,
      postedDaysAgo: daysAgo(postedAt),
      postedAt,
      deadline: "Đang tuyển (LinkedIn)",
      skills,
      summary: `Tin tuyển dụng vị trí ${title} tại ${company} (${rawLoc}) lấy trực tiếp từ LinkedIn.`,
      description: [`Vị trí ${title} đang tuyển trên LinkedIn tại ${company} (${rawLoc}).`],
      requirements: [`Kỹ năng liên quan: ${skills.join(", ")}.`, "Xem chi tiết JD đầy đủ qua nút Xem trên LinkedIn."],
      benefits: ["Theo chính sách đãi ngộ công bố trên LinkedIn của doanh nghiệp."]
    });
  }
  return jobs;
}

export function parseLinkedInJobDetail(htmlText, baseJob = {}) {
  const markupM = String(htmlText || "").match(/<div[^>]*show-more-less-html__markup[^>]*>([\s\S]*?)<\/div>/i);
  const cleanDesc = markupM ? stripTags(markupM[1]) : "";
  const lines = cleanDesc.split("\n").map((l) => l.replace(/^[-•*]\s*/, "").trim()).filter((l) => l.length > 8);
  const seniorityM = String(htmlText || "").match(/Seniority level[\s\S]{0,200}?<span[^>]*description__job-criteria-text[^>]*>([\s\S]*?)<\/span>/i);
  const seniority = seniorityM ? stripTags(seniorityM[1]) : "";
  const salaryM = String(htmlText || "").match(/<div[^>]*salary[^>]*>([\s\S]*?)<\/div>/i);
  const [salaryText, salaryMin, salaryMax] = parseSalary((salaryM ? stripTags(salaryM[1]) : "") || cleanDesc);

  const title = baseJob.title || "";
  const location = baseJob.location || "Việt Nam";
  const skills = extractSkills(`${title}\n${cleanDesc}`);
  const [experience, minYears] = inferExperience(title, seniority, cleanDesc);
  const workMode = inferWorkMode(title, location, cleanDesc);

  const reqs = lines.filter((l) => /(kinh nghiệm|experience|yêu cầu|require|proficient|knowledge|thành thạo)/i.test(l)).slice(0, 5);
  const bens = lines.filter((l) => /(benefit|quyền lợi|phúc lợi|thưởng|bảo hiểm|insurance|bonus|leave)/i.test(l)).slice(0, 4);

  const merged = {
    ...baseJob,
    skills,
    experience,
    minYears,
    workMode,
    category: inferCategory(title, skills),
    summary: (lines[0] || baseJob.summary || "").slice(0, 260),
    description: lines.slice(0, 6).length ? lines.slice(0, 6) : baseJob.description || [],
    requirements: reqs.length ? reqs : lines.slice(6, 10).length ? lines.slice(6, 10) : baseJob.requirements || [],
    benefits: bens.length ? bens : baseJob.benefits || ["Theo chính sách công bố trên LinkedIn."]
  };
  if (salaryMin || (salaryText && salaryText !== "Thỏa thuận (LinkedIn)")) {
    merged.salaryText = salaryText;
    merged.salaryMin = salaryMin;
    merged.salaryMax = salaryMax;
  }
  return merged;
}

export function parseJSearchResponse(payload) {
  return (payload?.data || []).reduce((acc, item, idx) => {
    const title = String(item?.job_title || "").trim();
    const company = String(item?.employer_name || "").trim();
    if (!title || !company) return acc;
    const rawId = String(item.job_id || `js-${idx + 1}`);
    const shortId = rawId.replace(/[^A-Za-z0-9]/g, "").slice(0, 14) || String(idx + 1);
    const desc = String(item.job_description || "").trim();
    const rawLoc = [item.job_city, item.job_country].filter(Boolean).join(", ") || "Vietnam";
    const skills = extractSkills(`${title}\n${desc}`);
    const [experience, minYears] = inferExperience(title, "", desc);
    const descLines = desc.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 10).slice(0, 5);
    let [salaryText, salaryMin, salaryMax] = parseSalary(desc);
    if (item.job_min_salary && item.job_max_salary) {
      salaryText = `${Number(item.job_min_salary).toLocaleString()} - ${Number(item.job_max_salary).toLocaleString()} (${(item.job_salary_period || "GROSS").toUpperCase()})`;
    }
    const postedAt = String(item.job_posted_at_datetime_utc || "").slice(0, 10) || new Date().toISOString().slice(0, 10);
    acc.push({
      id: `li-${shortId}`,
      linkedinJobId: rawId,
      linkedinUrl: item.job_apply_link || "https://www.linkedin.com/jobs/",
      source: "linkedin",
      title,
      company,
      companyLogo: companyLogo(company),
      category: inferCategory(title, skills),
      location: item.job_is_remote ? "Remote" : normalizeLocation(rawLoc),
      workMode: item.job_is_remote ? "Remote" : inferWorkMode(title, rawLoc, desc),
      experience,
      minYears,
      salaryText,
      salaryMin,
      salaryMax,
      postedDaysAgo: daysAgo(postedAt),
      postedAt,
      deadline: "Đang tuyển (LinkedIn)",
      skills,
      summary: (descLines[0] || `${title} tại ${company}`).slice(0, 260),
      description: (item.job_highlights?.Responsibilities || []).slice(0, 5).length ? item.job_highlights.Responsibilities.slice(0, 5) : descLines.length ? descLines : [`Vị trí ${title} tại ${company}.`],
      requirements: (item.job_highlights?.Qualifications || []).slice(0, 5).length ? item.job_highlights.Qualifications.slice(0, 5) : [`Kỹ năng liên quan: ${skills.join(", ")}.`],
      benefits: (item.job_highlights?.Benefits || []).slice(0, 4).length ? item.job_highlights.Benefits.slice(0, 4) : ["Theo chính sách của doanh nghiệp công bố trên LinkedIn."]
    });
    return acc;
  }, []);
}

export function getLatestCachedLinkedInJobs() {
  return LATEST_JOBS;
}

function filterFallback(keywords, location, workMode, experience) {
  const kw = String(keywords || "").trim().toLowerCase();
  const loc = String(location || "").trim().toLowerCase();
  const wm = String(workMode || "").trim().toLowerCase();
  const exp = String(experience || "").trim().toLowerCase();
  const hits = FALLBACK_JOBS.filter((j) => {
    const blob = `${j.title} ${j.company} ${j.category} ${(j.skills || []).join(" ")} ${j.summary}`.toLowerCase();
    if (kw && !kw.split(/[\s,/]+/).some((t) => t.length >= 2 && blob.includes(t))) return false;
    if (loc && loc !== "vietnam" && loc !== "việt nam") {
      const jl = String(j.location || "").toLowerCase();
      if (loc.includes("remote")) {
        if (String(j.workMode || "").toLowerCase() !== "remote" && !jl.includes("remote")) return false;
      } else if (!jl.includes(loc) && !loc.includes(jl)) {
        return false;
      }
    }
    if (wm && String(j.workMode || "").toLowerCase() !== wm) return false;
    if (exp && !String(j.experience || "").toLowerCase().includes(exp)) return false;
    return true;
  });
  return hits.length ? hits : FALLBACK_JOBS;
}

export async function handleJobs({ method, query = {}, env = {} }) {
  if (method !== "GET") return [405, { error: "METHOD_NOT_ALLOWED" }];

  const jobIdParam = String(query.jobId || "").trim();
  if (jobIdParam) {
    const cleanId = jobIdParam.replace(/^li-/, "");
    const cacheId = `li-${cleanId}`;
    const cached = DETAIL_CACHE.get(cacheId);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) return [200, { job: cached.data, source: "linkedin_live" }];
    if (/^\d+$/.test(cleanId)) {
      try {
        const res = await fetch(`${LINKEDIN_DETAIL_URL}${cleanId}`, { headers: DEFAULT_HEADERS });
        if (res.ok) {
          const detail = parseLinkedInJobDetail(await res.text(), { id: cacheId, linkedinJobId: cleanId, source: "linkedin" });
          DETAIL_CACHE.set(cacheId, { ts: Date.now(), data: detail });
          return [200, { job: detail, source: "linkedin_live" }];
        }
      } catch {
        // fallback below
      }
    }
    const found = FALLBACK_JOBS.find((j) => j.id === jobIdParam || j.id === cacheId);
    return found ? [200, { job: found, source: "fallback_cache" }] : [404, { error: "NOT_FOUND" }];
  }

  const userKw = String(query.keywords || "").trim();
  const keywords = userKw || "Software Engineer";
  const location = String(query.location || "Vietnam").trim() || "Vietnam";
  const workMode = String(query.workMode || "").trim();
  const experience = String(query.experience || "").trim();
  const start = Math.max(0, Number(query.start || 0) || 0);
  const limit = Math.min(25, Math.max(1, Number(query.limit || 16) || 16));
  const forceRefresh = query.refresh === "1" || query.refresh === "true";

  const cacheKey = `${keywords.toLowerCase()}|${location.toLowerCase()}|${workMode.toLowerCase()}|${experience.toLowerCase()}|${start}|${limit}`;
  const cached = SEARCH_CACHE.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return [200, cached.data];
  }

  const rapidKey = String(env?.RAPIDAPI_KEY || "").trim();
  let provider = String(env?.LINKEDIN_PROVIDER || "").trim().toLowerCase() || (rapidKey ? "jsearch" : "linkedin_guest");
  const mappedLoc = LOCATION_MAP[location.toLowerCase()] || location;
  let jobs = [];
  let errorReason = "";

  try {
    if (provider === "jsearch" && rapidKey) {
      const qs = new URLSearchParams({ query: `${keywords} in ${mappedLoc} via linkedin`, page: String(Math.floor(start / 10) + 1), num_pages: "1" });
      const res = await fetch(`${JSEARCH_URL}?${qs}`, {
        headers: { "X-RapidAPI-Key": rapidKey, "X-RapidAPI-Host": "jsearch.p.rapidapi.com" }
      });
      if (!res.ok) throw new Error(`JSearch HTTP ${res.status}`);
      jobs = parseJSearchResponse(await res.json());
    } else if (provider === "fresh_linkedin" && rapidKey) {
      const qs = new URLSearchParams({ keyword: keywords, location: mappedLoc, offset: String(start), limit: String(limit) });
      if (WORK_MODE_CODES[workMode.toLowerCase()]) qs.set("f_WT", WORK_MODE_CODES[workMode.toLowerCase()]);
      const res = await fetch(`${FRESH_LINKEDIN_URL}?${qs}`, {
        headers: { "X-RapidAPI-Key": rapidKey, "X-RapidAPI-Host": "fresh-linkedin-scraper-api.p.rapidapi.com" }
      });
      if (!res.ok) throw new Error(`Fresh LinkedIn HTTP ${res.status}`);
      const json = await res.json();
      jobs = (json?.data || []).map((item, idx) => {
        const comp = typeof item.company === "object" ? item.company?.name : item.company;
        const jid = String(item.id || `fl-${idx + 1}`);
        const desc = stripTags(item.description || "");
        const skills = extractSkills(`${item.title}\n${desc}`);
        const [exp, minYears] = inferExperience(item.title || "", item.seniority_level || "", desc);
        const [salaryText, salaryMin, salaryMax] = parseSalary(desc);
        return {
          id: `li-${jid}`,
          linkedinJobId: jid,
          linkedinUrl: item.apply_url || `https://www.linkedin.com/jobs/view/${jid}`,
          source: "linkedin",
          title: item.title || "LinkedIn Role",
          company: comp || "LinkedIn Company",
          companyLogo: companyLogo(comp),
          category: inferCategory(item.title || "", skills),
          location: normalizeLocation(item.location || mappedLoc),
          workMode: item.workplace_type || inferWorkMode(item.title || "", item.location || "", desc),
          experience: exp,
          minYears,
          salaryText,
          salaryMin,
          salaryMax,
          postedDaysAgo: daysAgo(item.posted_date || ""),
          postedAt: (item.posted_date || "").slice(0, 10) || new Date().toISOString().slice(0, 10),
          deadline: "Đang tuyển (LinkedIn)",
          skills,
          summary: desc.slice(0, 260) || `${item.title} tại ${comp}`,
          description: desc.split("\n").slice(0, 5),
          requirements: [`Kỹ năng liên quan: ${skills.join(", ")}.`],
          benefits: ["Theo chính sách công bố trên LinkedIn."]
        };
      });
    } else {
      provider = "linkedin_guest";
      const qs = new URLSearchParams({ keywords, location: mappedLoc, start: String(start) });
      if (WORK_MODE_CODES[workMode.toLowerCase()]) qs.set("f_WT", WORK_MODE_CODES[workMode.toLowerCase()]);
      if (EXPERIENCE_CODES[experience.toLowerCase()]) qs.set("f_E", EXPERIENCE_CODES[experience.toLowerCase()]);
      const res = await fetch(`${LINKEDIN_SEARCH_URL}?${qs}`, { headers: DEFAULT_HEADERS });
      if (!res.ok) throw new Error(`LinkedIn HTTP ${res.status}`);
      jobs = parseLinkedInGuestCards(await res.text());
      for (let i = 0; i < Math.min(4, jobs.length); i++) {
        const jid = jobs[i].linkedinJobId;
        if (!/^\d+$/.test(jid)) continue;
        try {
          const dr = await fetch(`${LINKEDIN_DETAIL_URL}${jid}`, { headers: DEFAULT_HEADERS });
          if (dr.ok) {
            jobs[i] = parseLinkedInJobDetail(await dr.text(), jobs[i]);
            DETAIL_CACHE.set(jobs[i].id, { ts: Date.now(), data: jobs[i] });
          }
        } catch {
          // keep summary card
        }
      }
    }
  } catch (err) {
    errorReason = String(err?.message || err);
  }

  if (jobs.length) {
    const trimmed = jobs.slice(0, limit);
    LATEST_JOBS = trimmed;
    const payload = {
      jobs: trimmed,
      source: "linkedin_live",
      provider,
      query: { keywords, location, workMode, experience },
      total: trimmed.length,
      fetchedAt: new Date().toISOString(),
      warning: null
    };
    SEARCH_CACHE.set(cacheKey, { ts: Date.now(), data: payload });
    return [200, payload];
  }

  const fallback = filterFallback(userKw, location, workMode, experience).slice(0, limit);
  return [
    200,
    {
      jobs: fallback,
      source: "fallback_cache",
      provider,
      query: { keywords, location, workMode, experience },
      total: fallback.length,
      fetchedAt: new Date().toISOString(),
      warning: `Không thể kết nối trực tiếp tới LinkedIn (${errorReason || "không có kết quả"}). Đang hiển thị dữ liệu việc làm dự phòng.`
    }
  ];
}
