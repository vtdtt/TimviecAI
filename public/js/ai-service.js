(function () {
  function normalizeText(str) {
    return (str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .trim();
  }

  function parseSkills(skillsStr) {
    return (skillsStr || "")
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function computeJobMatch(job, cv) {
    const cvSkills = parseSkills(cv.skills).map(normalizeText);
    const cvTitle = normalizeText(cv.title);
    const cvExpYears = Number(cv.experienceYears || 0);
    const cvLoc = normalizeText(cv.location);
    const cvTargetSalary = Number(cv.targetSalary || 0);

    let score = 35; // Điểm nền

    // 1. Khớp kỹ năng (tối đa +42 điểm)
    const jobSkillsNorm = job.skills.map(normalizeText);
    if (cvSkills.length > 0 && jobSkillsNorm.length > 0) {
      let matchedCount = 0;
      jobSkillsNorm.forEach((js) => {
        const hit = cvSkills.some(
          (cs) => cs.includes(js) || js.includes(cs)
        );
        if (hit) matchedCount += 1;
      });
      score += Math.round((matchedCount / jobSkillsNorm.length) * 42);
    }

    // 2. Khớp tên vị trí (tối đa +12 điểm)
    const jobTitleNorm = normalizeText(job.title);
    if (cvTitle) {
      const titleTokens = cvTitle.split(/\s+/).filter((t) => t.length >= 2);
      const tokenHits = titleTokens.filter((t) => jobTitleNorm.includes(t)).length;
      if (tokenHits > 0) {
        score += Math.min(12, tokenHits * 4);
      }
    }

    // 3. Khớp kinh nghiệm (+8 hoặc trừ nhẹ nếu thiếu nhiều)
    if (cvExpYears >= job.minYears) {
      score += 7;
    } else if (job.minYears - cvExpYears >= 2) {
      score -= 10;
    }

    // 4. Khớp địa điểm hoặc Remote (+4 điểm)
    const jobLocNorm = normalizeText(job.location);
    if (
      job.workMode === "Remote" ||
      (cvLoc && (jobLocNorm.includes(cvLoc) || cvLoc.includes(jobLocNorm)))
    ) {
      score += 4;
    }

    // 5. Khớp lương mong muốn
    if (cvTargetSalary > 0 && job.salaryMax > 0 && job.salaryMax < cvTargetSalary) {
      score -= 6;
    }

    return Math.max(15, Math.min(99, score));
  }

  function findFaqMatches(query, topK = 3, minScore = 0.25) {
    const list = window.FAQ_DATA || [];
    if (!list.length) return [];
    const tokens = new Set(normalizeText(query).split(/[^a-z0-9]+/).filter((t) => t.length >= 2));
    if (!tokens.size) return [];
    return list
      .map((entry) => {
        let best = 0;
        for (const qText of entry.q || []) {
          const qt = new Set(normalizeText(qText).split(/[^a-z0-9]+/).filter((t) => t.length >= 2));
          if (!qt.size) continue;
          let overlap = 0;
          for (const t of tokens) if (qt.has(t)) overlap += 1;
          const score = overlap / Math.sqrt(tokens.size * qt.size);
          if (score > best) best = score;
        }
        return { score: best, entry };
      })
      .filter((x) => x.score >= minScore)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }

  function buildSystemPrompt(mode, cv, jobs, userMessage = "") {
    const modeDesc = {
      general: "Tư vấn nghề nghiệp tổng hợp, giải đáp mọi thắc mắc trong chủ đề tìm việc, lọc và gợi ý việc làm phù hợp nhất từ LinkedIn & hệ thống.",
      cv_review: "Chuyên gia nhân sự & ATS chấm điểm CV, chỉ ra lỗi thiếu số liệu/từ khóa và viết lại bullet points.",
      interview: "HR / Tech Lead đang phỏng vấn thử 1-1: mỗi lượt chỉ hỏi 1 câu hỏi sát vị trí, nhận xét câu trả lời trước đó rồi mới hỏi tiếp.",
      roadmap: "Cố vấn lộ trình nghề nghiệp 3-6 tháng, chuyển ngành và chiến lược đàm phán lương tại Việt Nam."
    };

    const jobsBrief = (jobs || [])
      .slice(0, 20)
      .map((j) => {
        const m = computeJobMatch(j, cv);
        const urlPart = j.linkedinUrl ? ` | LinkedIn: ${j.linkedinUrl}` : "";
        return `- [${j.id}] ${j.title} | ${j.company} | ${j.location} (${j.workMode}) | ${j.salaryText} | KN: ${j.experience} | Skills: ${(j.skills || []).join(", ")} | Hợp CV: ${m}%${urlPart}`;
      })
      .join("\n");

    const faqNotes = userMessage ? findFaqMatches(userMessage, 3, 0.25).map((x) => `- ${x.entry.a}`).join("\n") : "";

    return `Bạn là Trợ lý AI Tuyển dụng & Tư vấn Nghề nghiệp của nền tảng TimViec (Việt Nam).
Trả lời bằng tiếng Việt tự nhiên, súc tích, thực tế, trình bày rõ ràng bằng gạch đầu dòng.

CHẾ ĐỘ HIỆN TẠI: ${mode} — ${modeDesc[mode] || modeDesc.general}

HỒ SƠ CV HIỆN TẠI CỦA ỨNG VIÊN:
- Họ tên: ${cv.name || "Chưa cập nhật"}
- Vị trí mục tiêu: ${cv.title || "Chưa cập nhật"}
- Kinh nghiệm: ${cv.experienceYears || 0} năm
- Lương mong muốn: ${cv.targetSalary ? cv.targetSalary + " triệu VNĐ" : "Chưa đặt"}
- Địa điểm: ${cv.location || "Chưa cập nhật"}
- Kỹ năng: ${cv.skills || "Chưa cập nhật"}
- Mục tiêu: ${cv.summary || "Chưa cập nhật"}
- Kinh nghiệm chi tiết: ${cv.experienceText || "Chưa cập nhật"}
- Học vấn: ${cv.education || "Chưa cập nhật"}

DANH SÁCH VIỆC LÀM ĐANG TUYỂN (NGUỒN LINKEDIN / HỆ THỐNG):
${jobsBrief}
${faqNotes ? `\nTÀI LIỆU THAM KHẢO ĐÃ KIỂM DUYỆT:\n${faqNotes}\n` : ""}
QUY TẮC BẮT BUỘC:
${(window.CHAT_RULES?.rules || []).map((r) => `- ${r}`).join("\n")}
- Nếu câu hỏi không liên quan tới trọng tâm tìm việc, tuyển dụng, CV, phỏng vấn, lương thưởng, lộ trình nghề nghiệp hoặc quyền lợi khi đi làm, hãy từ chối ngắn gọn bằng câu: "${window.CHAT_RULES?.replies?.out_of_scope || "Phần này ngoài chuyên môn của mình. Mình chỉ hỗ trợ tìm việc: lọc việc làm, CV, phỏng vấn, lương và lộ trình nghề nghiệp."}"
- Chỉ gợi ý các việc làm có trong danh sách trên nếu người dùng hỏi tìm việc hoặc hỏi việc phù hợp; nêu rõ lý do hợp và độ phù hợp (%).
- Khi bạn nhắc đến hoặc gợi ý 1 hay nhiều việc làm cụ thể từ danh sách trên, hãy thêm đúng 1 dòng ở cuối câu trả lời theo định dạng: [JOBS:id1,id2] (thay bằng các id phù hợp) để giao diện hiển thị thẻ việc làm cho người dùng bấm xem chi tiết.`;
  }

  async function callGeminiAPI({ apiKey, model, systemPrompt, history, userMessage }) {
    const cleanModel = (model || "gemini-4-hydrogen").trim();
    const cleanKey = apiKey.trim();
    const contents = history
      .slice(-10)
      .filter((m) => String(m.text || "").trim())
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.text }]
      }));
    while (contents.length > 0 && contents[0].role === "model") {
      contents.shift();
    }

    contents.push({
      role: "user",
      parts: [{ text: userMessage }]
    });

    const payload = JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      // Gemini 3 trở lên bỏ temperature; token suy luận tính vào maxOutputTokens
      generationConfig: /^gemini-([3-9])/.test(cleanModel)
        ? { maxOutputTokens: 4096, thinkingConfig: { thinkingLevel: "low" } }
        : { temperature: 0.7, maxOutputTokens: 1200 }
    });

    const expressUrl = `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(
      cleanModel
    )}:generateContent`;
    const studioUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      cleanModel
    )}:generateContent`;

    const urlsToTry = cleanKey.startsWith("AQ.")
      ? [expressUrl, studioUrl]
      : [studioUrl, expressUrl];

    let res = null;
    let lastErrText = "";
    for (const targetUrl of urlsToTry) {
      res = await fetch(targetUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": cleanKey
        },
        body: payload
      });
      if (res.ok) break;
      lastErrText = await res.text();
      if (![400, 401, 403, 404].includes(res.status)) break;
    }

    if (!res || !res.ok) {
      throw new Error(`Gemini API lỗi (${res?.status || 500}): ${lastErrText.slice(0, 200)}`);
    }

    const data = await res.json();
    const text =
      data?.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text).join("") ||
      "Xin lỗi, AI chưa trả về nội dung.";
    return text;
  }

  async function callOpenAIAPI({ apiKey, model, baseUrl, systemPrompt, history, userMessage }) {
    const endpoint = `${(baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "")}/chat/completions`;
    const messages = [{ role: "system", content: systemPrompt }];

    history.slice(-10).forEach((m) => {
      messages.push({
        role: m.role === "assistant" ? "assistant" : "user",
        content: m.text
      });
    });
    messages.push({ role: "user", content: userMessage });

    const headers = { "Content-Type": "application/json" };
    if (apiKey && apiKey.trim()) {
      headers.Authorization = `Bearer ${apiKey.trim()}`;
    }

    const modelName = (model || "gpt-6.3-astra").trim();
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: modelName,
        messages,
        ...(/^(gpt-[56]|o\d)/.test(modelName) ? {} : { temperature: 0.7 })
      })
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI API lỗi (${res.status}): ${errText.slice(0, 200)}`);
    }

    const data = await res.json();
    // server tự host báo "fallback" khi không có câu trả lời và không có model: để web dùng bộ Demo
    if (data?.source === "fallback") return null;
    return data?.choices?.[0]?.message?.content || "Xin lỗi, AI chưa trả về nội dung.";
  }

  const DOMAIN_GUIDES = [
    {
      id: "cybersecurity",
      name: "An ninh mạng / Cybersecurity",
      triggers: ["an ninh mang", "cybersecurity", "cyber security", "bao mat", "pentest", "soc", "infosec", "hacker", "att"],
      matchJobTerms: ["an ninh mang", "security", "soc", "pentest", "bao mat", "siem"],
      roles: "SOC Analyst, Penetration Tester (Pentester), Security Engineer, GRC Specialist",
      skills: "Mạng máy tính (TCP/IP, DNS, HTTP), Linux, OWASP Top 10, Burp Suite, Wireshark, SIEM (Splunk/Wazuh), Python/Bash",
      certs: "CompTIA Security+, eJPT, CEH, PNPT hoặc OSCP",
      salary: "Fresher 10–16tr • Junior/Middle 18–35tr • Senior 35–65+tr",
      tip: "Thực hành lab trên TryHackMe / Hack The Box và viết báo cáo lỗ hổng (Write-up / Pentest Report) đưa vào Portfolio."
    },
    {
      id: "devops",
      name: "DevOps / Cloud Engineer",
      triggers: ["devops", "cloud", "sre", "docker", "kubernetes", "k8s", "aws", "azure", "gcp", "ci/cd", "terraform"],
      matchJobTerms: ["devops", "kubernetes", "docker", "aws", "ci/cd", "cloud"],
      roles: "DevOps Engineer, Cloud Engineer, Site Reliability Engineer (SRE)",
      skills: "Linux, Docker, Kubernetes, CI/CD (GitHub Actions/GitLab CI), Terraform, AWS/GCP, Monitoring (Prometheus/Grafana)",
      certs: "AWS Solutions Architect / DevOps, CKA (Kubernetes)",
      salary: "Junior 16–24tr • Middle 25–42tr • Senior 45–75tr",
      tip: "Xây dựng 1 pipeline CI/CD hoàn chỉnh tự động test + build Docker + deploy lên cloud để chứng minh năng lực."
    },
    {
      id: "mobile",
      name: "Lập trình Mobile (Flutter / React Native / iOS / Android)",
      triggers: ["mobile", "flutter", "react native", "ios", "android", "swift", "kotlin"],
      matchJobTerms: ["mobile", "flutter", "react native", "ios", "android", "swift", "kotlin"],
      roles: "Flutter Developer, React Native Developer, Android/iOS Engineer",
      skills: "Dart/Flutter hoặc Kotlin/Swift, REST API, State Management, Push Notification, tối ưu hiệu năng & publish App Store/Play Store",
      certs: "Portfolio có app đã phát hành lên Store hoặc repo hoàn chỉnh",
      salary: "Fresher 10–15tr • Middle 20–35tr • Senior 35–60tr",
      tip: "Đưa link tải app thật hoặc video demo mượt mà các màn hình và xử lý offline/API vào đầu CV."
    },
    {
      id: "finance_acc",
      name: "Kế toán / Kiểm toán / Tài chính",
      triggers: ["ke toan", "kiem toan", "tai chinh", "thue", "chung khoan", "ngan hang"],
      matchJobTerms: ["ke toan", "kiem toan", "tai chinh", "thue"],
      roles: "Kế toán tổng hợp, Kế toán thuế, Kiểm toán viên, Chuyên viên phân tích tài chính (FP&A)",
      skills: "Phần mềm MISA/SAP, Excel nâng cao, chuẩn mực kế toán VAS/IFRS, kê khai thuế & lập BCTC",
      certs: "Chứng chỉ Kế toán trưởng, ACCA, CPA, CFA",
      salary: "Junior 10–16tr • Middle 16–28tr • Trưởng nhóm/KTT 30–55tr",
      tip: "Nêu rõ quy mô hóa đơn/doanh thu hoặc số lượng pháp nhân bạn từng phụ trách quyết toán."
    },
    {
      id: "hr",
      name: "Nhân sự / Tuyển dụng / C&B",
      triggers: ["nhan su", "tuyen dung", "hr", "c&b", "hanh chinh"],
      matchJobTerms: ["tuyen dung", "hr", "nhan su", "sourcing", "recruiter"],
      roles: "IT Recruiter, HR Generalist, Talent Acquisition, C&B Specialist",
      skills: "Sourcing đa kênh (LinkedIn, các trang tuyển dụng), phỏng vấn hành vi, Luật Lao động, tính lương BHXH/Thuế TNCN",
      certs: "SHRM-CP, chứng chỉ Nghiệp vụ Nhân sự / C&B",
      salary: "Junior 10–16tr • Middle 16–26tr • HRBP/Manager 28–50tr",
      tip: "Ghi rõ số lượng vị trí tuyển thành công/tháng, thời gian lấp đầy vị trí (Time-to-fill) hoặc quy mô nhân sự từng quản lý."
    },
    {
      id: "logistics",
      name: "Logistics / Xuất nhập khẩu / Chuỗi cung ứng",
      triggers: ["logistics", "xuat nhap khau", "xnk", "supply chain", "chuoi cung ung", "kho van"],
      matchJobTerms: ["logistics", "xuat nhap khau", "supply chain"],
      roles: "Nhân viên chứng từ XNK, Điều phối vận tải, Chuyên viên thu mua (Purchasing/Supply Chain)",
      skills: "Incoterms, khai báo hải quan VNACCS, chứng từ L/C - B/L, Excel/ERP, tiếng Anh thương mại",
      certs: "Nghiệp vụ Xuất nhập khẩu, FIATA, CSCP",
      salary: "Junior 9–15tr • Middle 16–25tr • Manager 28–50tr",
      tip: "Nhấn mạnh kinh nghiệm xử lý lô hàng Sea/Air, đàm phán forwarder giúp giảm chi phí vận chuyển bao nhiêu %."
    }
  ];

  const STOP_WORDS = new Set([
    "toi", "minh", "em", "anh", "chi", "ban", "muon", "can", "tim", "goi", "y",
    "viec", "lam", "cong", "lien", "quan", "den", "ve", "cho", "giup", "co",
    "khong", "nao", "nhung", "cac", "mot", "la", "o", "tai", "tu", "luong",
    "tren", "duoi", "muc", "trieu", "tr", "job", "jobs", "hay", "va", "hoac",
    "hien", "nay", "nhat", "phu", "hop", "voi", "cua", "nhu", "the", "sao",
    "duoc", "gi", "hoi", "tu", "van", "them", "xin"
  ]);

  function findDomainGuide(q) {
    return DOMAIN_GUIDES.find((d) => d.triggers.some((t) => q.includes(t))) || null;
  }

  function extractTopicTokens(q) {
    return q
      .split(/[^a-z0-9]+/)
      .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok) && !/^\d+$/.test(tok));
  }

  // Bộ máy Demo thông minh chạy offline khi chưa nhập API Key
  function isOtherCommand(normalized) {
    return /^(cham (diem )?cv|danh gia cv|tim (giup minh )?(viec|job)|goi y viec|ket thuc|dung (lai|phong van))/.test(normalized);
  }

  const EXTRA_CAREER_TERMS = [
    "react", "reactjs", "vue", "angular", "nextjs", "node", "nodejs", "nestjs", "typescript", "javascript",
    "python", "fastapi", "django", "java", "spring", "golang", "php", "ruby", "flutter", "kotlin", "swift",
    "docker", "kubernetes", "k8s", "aws", "azure", "gcp", "terraform", "ci/cd", "linux", "git",
    "sql", "mysql", "postgresql", "postgres", "mongodb", "redis", "kafka", "power bi", "powerbi", "tableau", "excel",
    "figma", "wireframe", "design system", "rest api", "graphql", "microservices", "playwright", "selenium", "postman",
    "siem", "owasp", "wireshark", "llm", "rag", "langchain", "agile", "scrum", "b2b", "saas", "crm", "seo", "ads"
  ];

  function isRelatedToCareer(q, jobs = []) {
    const rules = window.CHAT_RULES;
    if (!q || !rules) return true;
    const match = (pattern) => new RegExp(`(?<![a-z0-9])(?:${pattern})(?![a-z0-9])`).test(q);
    if (match(rules.in_scope) || match(rules.strong)) return true;
    if (EXTRA_CAREER_TERMS.some((t) => match(t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))) return true;
    if (Array.isArray(jobs)) {
      for (const job of jobs) {
        for (const s of job?.skills || []) {
          const ns = normalizeText(s);
          if (ns.length >= 2 && match(ns.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))) return true;
        }
        const comp = normalizeText(job?.company || "");
        if (comp.length >= 3 && match(comp.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))) return true;
      }
    }
    return findFaqMatches(q, 1, 0.45).length > 0;
  }

  function guardReply(message, options = {}) {
    const rules = window.CHAT_RULES;
    if (!rules) return null;
    const q = String(message || "").toLowerCase().replace(/đ/g, "d").normalize("NFD").replace(/\p{Mn}/gu, "").trim();
    if (!q) return rules.replies.out_of_scope;
    const match = (pattern) => new RegExp(`(?<![a-z0-9])(?:${pattern})(?![a-z0-9])`).test(q);
    const rule = rules.safety.find((r) => match(r.pattern));
    if (rule) return rule.reply;
    if (match(rules.off_topic) && !match(rules.strong)) return rules.replies.out_of_scope;

    if (
      /^(xin )?(chao|hello|hi|hey|alo)( ban| ad| bot| oi| a)?[ !.,]*$/.test(q) ||
      /^(ok |oke |vang |da )?(cam on|thank|thanks|tks)( ban| ad| nhe| nha| nhieu| a)*[ !.,]*$/.test(q) ||
      /^(ban la ai|ban lam duoc gi|giup duoc gi)/.test(q)
    ) {
      return null;
    }
    if (options.mode === "interview" || options.interviewActive) return null;
    if (isRelatedToCareer(q, options.jobs || [])) return null;

    const history = Array.isArray(options.history) ? options.history : [];
    if (history.length > 0 && q.length <= 60 && new RegExp(rules.follow_up).test(q)) {
      const prevUsers = history.filter((m) => m?.role === "user").map((m) => normalizeText(m?.text || m?.content || ""));
      const prev = prevUsers[prevUsers.length - 1];
      if (prev && isRelatedToCareer(prev, options.jobs || [])) return null;
    }
    return rules.replies.out_of_scope;
  }

  function runDemoEngine({ mode, cv, jobs, userMessage, interviewState }) {
    const q = normalizeText(userMessage);
    const cvSkills = parseSkills(cv.skills);

    // 0. Nếu câu hỏi gắn ngữ cảnh phân tích 1 job cụ thể (chứa mã job-XX hoặc li-XXXX)
    const specificJobMatch = userMessage.match(/\[((?:job|li)-[a-z0-9_-]+)\]/i);
    if (specificJobMatch) {
      const targetJob = jobs.find((j) => j.id.toLowerCase() === specificJobMatch[1].toLowerCase());
      if (targetJob) {
        const matchPct = computeJobMatch(targetJob, cv);
        const cvSkillsNorm = cvSkills.map(normalizeText);
        const matchedSkills = targetJob.skills.filter((s) =>
          cvSkillsNorm.some((cs) => cs.includes(normalizeText(s)) || normalizeText(s).includes(cs))
        );
        const missingSkills = targetJob.skills.filter((s) => !matchedSkills.includes(s));

        return {
          text:
            `Phân tích mức độ phù hợp của bạn với vị trí **${targetJob.title}** tại **${targetJob.company}**:\n\n` +
            `- **Độ phù hợp ước tính:** **${matchPct}%**\n` +
            `- **Kỹ năng bạn đã có:** ${matchedSkills.length ? matchedSkills.join(", ") : "Chưa khớp từ khóa trực tiếp — nên bổ sung vào CV nếu bạn đã từng làm"}\n` +
            `- **Kỹ năng nên nhấn mạnh / bổ sung:** ${missingSkills.length ? missingSkills.join(", ") : "Bạn đã phủ đủ kỹ năng cốt lõi!"}\n` +
            `- **Mức lương & Hình thức:** ${targetJob.salaryText} (${targetJob.workMode} — ${targetJob.location})\n\n` +
            `💡 **Mẹo ứng tuyển:** Trong thư giới thiệu, hãy nêu 1 dự án cụ thể liên quan tới **${targetJob.skills.slice(0, 2).join(" & ")}** kèm kết quả đo lường được (ví dụ: tăng tốc độ, giảm lỗi, hoặc số lượng người dùng).`,
          recommendedJobIds: [targetJob.id],
          nextInterviewState: interviewState
        };
      }
    }

    // 1. Chào hỏi / Hỏi khả năng của trợ lý
    if (
      /^(xin )?chao\b|^hello\b|^hi\b/.test(q) ||
      q.includes("ban la ai") ||
      q.includes("lam duoc gi") ||
      q.includes("giup duoc gi")
    ) {
      return {
        text:
          `Chào bạn! Mình là **Trợ lý AI Tư vấn Nghề nghiệp**.\n\n` +
          `Bạn có thể hỏi mình bất kỳ chủ đề nào như:\n` +
          `- **Tìm & lọc việc làm:** *"Tìm việc React/Node.js lương > 20 triệu"*, *"Có việc an ninh mạng không?"*\n` +
          `- **Đánh giá & sửa CV:** *"Chấm điểm CV của tôi"*, *"Cách viết mục tiêu nghề nghiệp cho Fresher"*\n` +
          `- **Luyện phỏng vấn 1-1:** *"Bắt đầu phỏng vấn thử"* hoặc *"HR hỏi điểm yếu thì trả lời sao?"*\n` +
          `- **Tư vấn ngành & lộ trình:** *"Học gì để làm An ninh mạng / DevOps / Data Analyst?"*`,
        recommendedJobIds: [],
        nextInterviewState: interviewState
      };
    }

    // Đang phỏng vấn mà người dùng ra lệnh khác thì thoát phiên, không chấm lệnh đó như câu trả lời
    if (interviewState?.active && isOtherCommand(q)) {
      interviewState = { active: false, step: 0 };
      if (mode === "interview") mode = "general";
    }

    // 2. Chế độ Luyện phỏng vấn (hoặc người dùng yêu cầu phỏng vấn)
    const asksInterviewTips =
      q.includes("diem yeu") ||
      q.includes("diem manh") ||
      q.includes("cau hoi nguoc") ||
      q.includes("tai sao nghi viec") ||
      q.includes("chuan bi phong van");

    if (asksInterviewTips) {
      return {
        text:
          `🎯 **Mẹo trả lời các câu hỏi phỏng vấn HR hay hỏi nhất:**\n\n` +
          `- **Điểm yếu của bạn là gì?** Đừng nói *"em cầu toàn quá"*. Hãy chọn 1 điểm yếu thật nhưng **không chí mạng** với vị trí ứng tuyển và nêu rõ **bạn đang khắc phục thế nào** (VD: *"Trước đây mình hay ôm đồm việc kỹ thuật mà ít viết tài liệu, hiện mình đã tập thói quen viết checklist & doc ngắn sau mỗi sprint"*).\n` +
          `- **Tại sao bạn nghỉ việc cũ?** Luôn giữ thái độ tích cực, tập trung vào **định hướng phát triển** (muốn bài toán quy mô lớn hơn, môi trường sản phẩm đúng chuyên môn), tuyệt đối không nói xấu sếp/công ty cũ.\n` +
          `- **Câu hỏi ngược lại cho nhà tuyển dụng:** Hãy hỏi *"Kỳ vọng của team đối với vị trí này trong 3 tháng đầu là gì?"* hoặc *"Quy trình review và phát triển năng lực của công ty diễn ra thế nào?"*.`,
        recommendedJobIds: [],
        nextInterviewState: interviewState
      };
    }

    const wantsInterview =
      mode === "interview" ||
      q.includes("phong van") ||
      q.includes("interview") ||
      (interviewState && interviewState.active && !q.includes("ket thuc") && !q.includes("dung lai"));

    if (wantsInterview && !q.includes("tim viec") && !q.includes("goi y viec")) {
      const role = cv.title || "Ứng viên chuyên môn";
      const step = interviewState?.active ? interviewState.step : 0;
      const questions = [
        `Hãy giới thiệu ngắn gọn về bản thân bạn và 1 dự án/thành tích bạn tự hào nhất phù hợp với vị trí **${role}**?`,
        `Trong quá trình làm việc với **${cvSkills.slice(0, 3).join(", ") || "chuyên môn của bạn"}**, đâu là sự cố hoặc bài toán khó nhất bạn từng xử lý? Bạn đã giải quyết theo từng bước như thế nào?`,
        `Nếu vào team mới và gặp yêu cầu gấp hoặc ý kiến trái chiều với đồng nghiệp/PM, bạn sẽ xử lý ra sao để đảm bảo tiến độ và chất lượng?`
      ];

      if (step === 0 || q.includes("bat dau") || q.includes("luyen phong van")) {
        return {
          text:
            `🎤 **Bắt đầu phiên phỏng vấn thử 1-1 (Vị trí: ${role})**\n\n` +
            `Mình sẽ đóng vai Hiring Manager và hỏi bạn 3 câu trọng tâm. Hãy trả lời như đang phỏng vấn thật (khuyến khích theo cấu trúc **STAR**: Tình huống - Nhiệm vụ - Hành động - Kết quả).\n\n` +
            `**Câu hỏi 1/3:** ${questions[0]}`,
          recommendedJobIds: [],
          nextInterviewState: { active: true, step: 1 }
        };
      }

      const wordCount = userMessage.trim().split(/\s+/).length;
      const hasNumbers = /\d+/.test(userMessage);
      let feedback = "";
      if (wordCount < 15) {
        feedback =
          "Câu trả lời hơi ngắn. Khi phỏng vấn thật, bạn nên mở rộng thêm bối cảnh cụ thể và vai trò cá nhân của bạn trong kết quả đó.";
      } else if (!hasNumbers) {
        feedback =
          "Ý chính khá rõ ràng! Tuy nhiên sẽ thuyết phục hơn nhiều nếu bạn thêm **số liệu cụ thể** (ví dụ: cải thiện 30%, phục vụ 5.000 người dùng, hoàn thành trước hạn 2 ngày).";
      } else {
        feedback =
          "Rất tốt! Câu trả lời có độ dài hợp lý và đã đưa được dẫn chứng/số liệu cụ thể — đây là điểm nhà tuyển dụng đánh giá rất cao.";
      }

      if (step < questions.length) {
        return {
          text:
            `✅ **Nhận xét câu trả lời của bạn:**\n${feedback}\n\n` +
            `**Câu hỏi ${step + 1}/3:** ${questions[step]}`,
          recommendedJobIds: [],
          nextInterviewState: { active: true, step: step + 1 }
        };
      }

      return {
        text:
          `✅ **Nhận xét câu cuối:**\n${feedback}\n\n` +
          `🏆 **Tổng kết buổi phỏng vấn thử:**\n` +
          `- Bạn đã hoàn thành đủ 3 vòng hỏi đáp cho vị trí **${role}**.\n` +
          `- **Điểm cần chuẩn bị thêm trước buổi phỏng vấn thật:** Chuẩn bị sẵn 2 câu hỏi ngược lại cho nhà tuyển dụng (về KPI 3 tháng đầu và quy trình làm việc của team).\n` +
          `Bạn có muốn mình gợi ý các job đang tuyển vị trí này để ứng tuyển luôn không?`,
        recommendedJobIds: [],
        nextInterviewState: { active: false, step: 0 }
      };
    }

    // 3. Chế độ Đánh giá & Chấm điểm CV
    if (
      mode === "cv_review" ||
      q.includes("cham diem cv") ||
      q.includes("danh gia cv") ||
      q.includes("sua cv") ||
      q.includes("nhan xet cv")
    ) {
      let score = 45;
      const strengths = [];
      const improvements = [];

      if (cv.name && cv.title) score += 10;
      if (cv.email && cv.phone) score += 8;
      if (cvSkills.length >= 5) {
        score += 12;
        strengths.push(`Liệt kê tốt **${cvSkills.length} kỹ năng** chuyên môn rõ ràng cho hệ thống lọc ATS.`);
      } else {
        improvements.push("Nên liệt kê ít nhất 5-8 kỹ năng cốt lõi khớp với mô tả công việc (JD).");
      }

      if ((cv.summary || "").length >= 50) {
        score += 8;
        strengths.push("Phần mục tiêu nghề nghiệp có định hướng rõ.");
      } else {
        improvements.push("Mục tiêu nghề nghiệp còn ngắn — hãy viết 2-3 câu nêu rõ số năm kinh nghiệm, thế mạnh và giá trị mang lại.");
      }

      const hasMetricsInExp = /\d+%|\d+\s*(nguoi|khach|du an|nam|trieu|lan)/i.test(cv.experienceText || "");
      if ((cv.experienceText || "").length >= 80) {
        score += 10;
        if (hasMetricsInExp) {
          score += 7;
          strengths.push("Kinh nghiệm làm việc đã có **số liệu định lượng** chứng minh hiệu quả.");
        } else {
          improvements.push("Phần kinh nghiệm đang thiên về mô tả nhiệm vụ. Hãy thêm **con số kết quả** (VD: 'Tối ưu tốc độ tải trang giảm 35%', 'Quản lý ngân sách 100tr/tháng với ROAS 4.2').");
        }
      } else {
        improvements.push("Phần kinh nghiệm/dự án cần bổ sung chi tiết 2-3 gạch đầu dòng theo công thức: **Hành động + Công cụ + Kết quả**.");
      }

      if (!(cv.education || "").trim()) {
        improvements.push("Bổ sung học vấn hoặc chứng chỉ chuyên môn để hồ sơ đầy đủ hơn.");
      }

      const finalScore = Math.min(98, score);
      return {
        text:
          `📊 **Kết quả chấm điểm CV của ${cv.name || "bạn"}: ${finalScore}/100 điểm**\n\n` +
          `**Điểm mạnh nổi bật:**\n` +
          (strengths.length ? strengths.map((s) => `- ${s}`).join("\n") : "- Đã có khung thông tin cơ bản để bắt đầu ứng tuyển.") +
          `\n\n**Điểm cần cải thiện để vượt vòng lọc hồ sơ:**\n` +
          (improvements.length ? improvements.map((i) => `- ${i}`).join("\n") : "- CV rất chỉn chu! Chỉ cần tinh chỉnh từ khóa theo từng JD trước khi nộp.") +
          `\n\n✍️ **Ví dụ cách viết lại câu mô tả ấn tượng hơn:**\n` +
          `- *Trước:* Tham gia phát triển giao diện web và sửa lỗi.\n` +
          `- *Sau:* Xây dựng 6 module chính bằng **${cvSkills[0] || "công nghệ cốt lõi"}**, rút ngắn thời gian thao tác người dùng **30%** và đạt **98%** điểm hiệu năng.`,
        recommendedJobIds: [],
        nextInterviewState: interviewState
      };
    }

    // 4. Các câu hỏi phổ biến về Email xin việc / Trái ngành / Chưa có kinh nghiệm / ATS / Portfolio
    if (q.includes("email") || q.includes("thu xin viec") || q.includes("cover letter")) {
      return {
        text:
          `✉️ **Mẫu Email ứng tuyển ngắn gọn, tỷ lệ phản hồi cao:**\n\n` +
          `- **Tiêu đề:** \`[Ứng tuyển ${cv.title || "Vị trí"}] - ${cv.name || "Họ tên"} - ${cv.experienceYears || 1} năm kinh nghiệm\`\n` +
          `- **Đoạn 1 (Mở đầu):** Nêu rõ vị trí ứng tuyển và nguồn biết tin.\n` +
          `- **Đoạn 2 (Giá trị cốt lõi):** Tóm tắt 2 điểm khớp nhất với JD kèm 1 số liệu thành tích (VD: kỹ năng ${cvSkills.slice(0, 3).join(", ") || "chuyên môn"}).\n` +
          `- **Đoạn 3 (Kết thúc):** Đính kèm CV dạng PDF đặt tên chuẩn \`CV_HoTen_ViTri.pdf\` và bày tỏ mong muốn trao đổi trong buổi phỏng vấn.\n\n` +
          `💡 Ngoài ra, khi bấm nút **Ứng tuyển** ở bất kỳ tin nào trên web, bạn có thể bấm **✨ AI viết hộ thư** để tạo ngay thư giới thiệu riêng cho tin đó!`,
        recommendedJobIds: [],
        nextInterviewState: interviewState
      };
    }

    if (q.includes("trai nganh") || q.includes("chuyen nganh") || q.includes("chua co kinh nghiem") || q.includes("thuc tap") || q.includes("fresher")) {
      return {
        text:
          `🚀 **Chiến lược xin việc cho Sinh viên mới ra trường / Trái ngành:**\n\n` +
          `- **Biến dự án cá nhân thành "kinh nghiệm":** Làm 2–3 dự án thực tế có tính ứng dụng (kèm link demo/GitHub hoặc case study) và trình bày chi tiết như dự án công ty.\n` +
          `- **Tận dụng kỹ năng chuyển đổi (Transferable Skills):** Giao tiếp, giải quyết vấn đề, phân tích số liệu, quản lý thời gian từ ngành/hoạt động cũ.\n` +
          `- **Lọc đúng cấp độ:** Nhắm tới các vị trí **Intern / Fresher** có chương trình đào tạo/mentor.\n` +
          `- **Mẹo CV:** Đẩy mục **Kỹ năng & Dự án thực tế** lên trên mục Học vấn nếu bạn đi làm trái ngành.`,
        recommendedJobIds: [],
        nextInterviewState: interviewState
      };
    }

    // 5. Tìm kiếm & Gợi ý việc làm (khi người dùng hỏi tìm việc / gợi ý job)
    const asksForJobs =
      q.includes("tim viec") ||
      q.includes("goi y") ||
      q.includes("co viec") ||
      q.includes("co job") ||
      q.includes("viec lam") ||
      q.includes("tuyen dung") ||
      q.includes("remote") ||
      /\d+\s*(tr|trieu|m\b)/.test(q);

    const matchedDomainGuide = findDomainGuide(q);

    // Nếu hỏi về lộ trình / học gì cho 1 ngành cụ thể (không hỏi danh sách tin tuyển dụng)
    if (!asksForJobs && (mode === "roadmap" || q.includes("lo trinh") || q.includes("deal luong") || q.includes("muc luong") || q.includes("hoc gi") || matchedDomainGuide)) {
      if (matchedDomainGuide) {
        return {
          text:
            `🧭 **Tư vấn nghề nghiệp ngành ${matchedDomainGuide.name}:**\n\n` +
            `- **Các vị trí phổ biến:** ${matchedDomainGuide.roles}\n` +
            `- **Kỹ năng & công cụ cốt lõi:** ${matchedDomainGuide.skills}\n` +
            `- **Chứng chỉ / Điểm cộng:** ${matchedDomainGuide.certs}\n` +
            `- **Mức lương tham khảo tại VN:** ${matchedDomainGuide.salary}\n\n` +
            `💡 **Lời khuyên thực chiến:** ${matchedDomainGuide.tip}`,
          recommendedJobIds: [],
          nextInterviewState: interviewState
        };
      }

      const role = cv.title || "Vị trí mục tiêu của bạn";
      const years = Number(cv.experienceYears || 0);
      const salaryRange =
        years >= 4 ? "35 - 55+ triệu" : years >= 2 ? "20 - 35 triệu" : years >= 1 ? "14 - 22 triệu" : "9 - 15 triệu";

      return {
        text:
          `📈 **Tư vấn Lộ trình & Đàm phán lương cho vị trí ${role} (${years} năm KN)**\n\n` +
          `- **Mức lương tham khảo thị trường VN:** Khoảng **${salaryRange}/tháng** (tùy quy mô công ty Product/Fintech/Outsourcing).\n` +
          `- **Giai đoạn 1 (Tháng 1):** Chuẩn hóa CV theo số liệu thực tế, làm mới 1-2 dự án tiêu biểu có link demo/portfolio.\n` +
          `- **Giai đoạn 2 (Tháng 2-3):** Bổ sung kỹ năng nâng cao thường xuất hiện trong JD lương cao (tối ưu hiệu năng, kiến trúc hệ thống, AI tools hoặc phân tích dữ liệu).\n` +
          `- **Mẹo Deal lương:** Khi HR hỏi mức lương mong muốn, hãy đưa ra **khoảng lương** (VD: *22 - 26 triệu gross*) thay vì 1 con số cứng, và hỏi thêm về thưởng tháng 13 / chu kỳ review lương.`,
        recommendedJobIds: [],
        nextInterviewState: interviewState
      };
    }

    // Kiểm tra FAQ tổng hợp (luật lao động, phỏng vấn, CV, lương, lộ trình...) trước khi fallback
    if (!asksForJobs) {
      const faqHits = findFaqMatches(userMessage, 1, 0.36);
      if (faqHits.length > 0) {
        return {
          text: faqHits[0].entry.a,
          recommendedJobIds: [],
          nextInterviewState: interviewState
        };
      }
      return {
        text:
          "Mình chưa trả lời được sâu câu này ở chế độ Demo. Bạn có thể cấu hình **Gemini 4 (gemini-4-hydrogen)** hoặc **OpenAI (gpt-6.3-astra)** trong **Cài đặt AI** để hỏi đáp tự do mọi câu hỏi về tìm việc, CV, phỏng vấn và nghề nghiệp.",
        recommendedJobIds: [],
        nextInterviewState: interviewState
      };
    }

    // 6. Xử lý tìm kiếm việc làm có kiểm tra khớp chủ đề chặt chẽ
    const salaryMatch = q.match(/(\d+)\s*(tr|trieu|m\b)/);
    const minSalaryAsk = salaryMatch ? Number(salaryMatch[1]) : 0;
    const asksRemote = q.includes("remote") || q.includes("tu xa");
    const asksHybrid = q.includes("hybrid");
    const asksHanoi = q.includes("ha noi") || q.includes("hn");
    const asksHcm = q.includes("ho chi minh") || q.includes("hcm") || q.includes("sai gon");
    const asksDanang = q.includes("da nang");

    const knownKeywords = [
      "react", "frontend", "backend", "node", "python", "fullstack", "java",
      "spring", "ai", "llm", "data", "sql", "power bi", "ui", "ux", "figma",
      "marketing", "content", "seo", "ads", "sales", "b2b", "ba",
      "business analyst", "qa", "tester", "playwright", "tuyen dung", "hr",
      "fresher", "junior", "senior", "an ninh mang", "security", "soc",
      "pentest", "devops", "kubernetes", "docker", "aws", "cloud", "mobile",
      "flutter", "ke toan", "tai chinh", "logistics"
    ];

    const matchedKnown = knownKeywords.filter((kw) => q.includes(kw));
    const freeTokens = extractTopicTokens(q).filter(
      (t) => !["ha", "noi", "ho", "chi", "minh", "sai", "gon", "da", "nang", "remote", "hybrid"].includes(t)
    );
    const searchTerms = Array.from(
      new Set([
        ...matchedKnown,
        ...(matchedDomainGuide ? matchedDomainGuide.matchJobTerms : []),
        ...freeTokens
      ])
    );

    const isGenericCvMatchQuery =
      q.includes("cv hien tai") || q.includes("hop voi cv") || searchTerms.length === 0;

    const scoredJobs = jobs.map((job) => {
      const jobBlob = normalizeText(
        `${job.title} ${job.company} ${job.category} ${job.experience} ${job.skills.join(" ")} ${job.summary}`
      );
      let topicHits = 0;
      searchTerms.forEach((term) => {
        if (jobBlob.includes(term)) topicHits += 1;
      });

      let rankScore = computeJobMatch(job, cv);
      if (minSalaryAsk > 0) {
        rankScore += job.salaryMax >= minSalaryAsk ? 18 : -40;
      }
      if (asksRemote) rankScore += job.workMode === "Remote" ? 28 : -40;
      if (asksHybrid && job.workMode === "Hybrid") rankScore += 15;
      if (asksHanoi) rankScore += normalizeText(job.location).includes("ha noi") ? 22 : -30;
      if (asksHcm) rankScore += normalizeText(job.location).includes("ho chi minh") ? 22 : -30;
      if (asksDanang) rankScore += normalizeText(job.location).includes("da nang") ? 22 : -30;
      if (searchTerms.length > 0) {
        rankScore += topicHits > 0 ? topicHits * 35 : -50;
      }

      return {
        job,
        matchPct: computeJobMatch(job, cv),
        topicHits,
        rankScore
      };
    });

    // Nếu người dùng hỏi theo một chuyên ngành/từ khóa cụ thể mà KHÔNG có job nào khớp
    if (!isGenericCvMatchQuery && searchTerms.length > 0) {
      const matchingTopicJobs = scoredJobs.filter((item) => item.topicHits > 0);
      if (matchingTopicJobs.length === 0) {
        let reply =
          `Hiện tại kho tin tuyển dụng trên hệ thống (**${jobs.length} việc làm mẫu**) **chưa có vị trí nào khớp trực tiếp** với yêu cầu **"${userMessage.trim()}"**.`;

        if (matchedDomainGuide) {
          reply +=
            `\n\nTuy nhiên, đây là hướng dẫn nhanh để bạn chuẩn bị tìm việc ngành **${matchedDomainGuide.name}**:\n` +
            `- **Vị trí nên tìm kiếm:** ${matchedDomainGuide.roles}\n` +
            `- **Kỹ năng nhà tuyển dụng lọc mạnh:** ${matchedDomainGuide.skills}\n` +
            `- **Chứng chỉ nên có:** ${matchedDomainGuide.certs}\n` +
            `- **Mức lương tham khảo:** ${matchedDomainGuide.salary}\n` +
            `- 💡 **Mẹo CV:** ${matchedDomainGuide.tip}`;
        } else {
          reply +=
            `\n\nCác nhóm ngành hiện đang có tin trên hệ thống gồm: **IT - Phần mềm, Data & AI, Thiết kế UI/UX, Marketing, Kinh doanh B2B, Tuyển dụng IT**.\n` +
            `Bạn có thể nhập thêm từ khóa khác hoặc gắn **Gemini / OpenAI API Key** trong **Cài đặt AI** để AI tư vấn chuyên sâu cho ngành của bạn!`;
        }

        return {
          text: reply,
          recommendedJobIds: [],
          nextInterviewState: interviewState
        };
      }

      matchingTopicJobs.sort((a, b) => b.rankScore - a.rankScore);
      const topPicks = matchingTopicJobs.slice(0, 3);
      const lines = topPicks.map(
        ({ job, matchPct }, idx) =>
          `${idx + 1}. **${job.title}** tại **${job.company}** (${job.location} • ${job.workMode}) — Lương **${job.salaryText}** | Hợp CV: **${matchPct}%**`
      );
      return {
        text:
          `Dưới đây là các vị trí phù hợp nhất với yêu cầu của bạn trên hệ thống:\n\n${lines.join("\n")}\n\n` +
          `Bấm **Xem job** bên dưới để xem JD chi tiết hoặc hỏi mình mẹo ứng tuyển cho từng vị trí nhé!`,
        recommendedJobIds: topPicks.map((p) => p.job.id),
        nextInterviewState: interviewState
      };
    }

    scoredJobs.sort((a, b) => b.rankScore - a.rankScore);
    const topPicks = scoredJobs.slice(0, 3);
    const lines = topPicks.map(
      ({ job, matchPct }, idx) =>
        `${idx + 1}. **${job.title}** tại **${job.company}** (${job.location} • ${job.workMode}) — Lương **${job.salaryText}** | Hợp CV: **${matchPct}%**`
    );

    const intro =
      minSalaryAsk || asksRemote || asksHanoi || asksHcm
        ? "Dựa theo tiêu chí bạn vừa nêu kết hợp với hồ sơ CV hiện tại, đây là những cơ hội phù hợp nhất trên hệ thống:"
        : `Dựa trên hồ sơ **${cv.title || "hiện tại"}** và bộ kỹ năng (${cvSkills.slice(0, 4).join(", ") || "cơ bản"}), mình đề xuất 3 việc làm nổi bật nhất cho bạn:`;

    return {
      text:
        `${intro}\n\n${lines.join("\n")}\n\n` +
        `Bạn có thể bấm trực tiếp vào thẻ việc làm bên dưới để xem JD chi tiết hoặc nhờ mình **chấm điểm CV / luyện phỏng vấn** cho vị trí bạn chọn!`,
      recommendedJobIds: topPicks.map((p) => p.job.id),
      nextInterviewState: interviewState
    };
  }

  function extractJobIdsFromText(rawText) {
    const regex = /\[JOBS:\s*([^\]]+)\]/gi;
    const foundIds = new Set();
    let match;
    while ((match = regex.exec(rawText)) !== null) {
      match[1]
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean)
        .forEach((id) => foundIds.add(id));
    }
    const cleanText = rawText.replace(regex, "").trim();
    return { cleanText, jobIds: Array.from(foundIds) };
  }

  async function callCloudProxy({ mode, cv, jobs, history, userMessage }) {
    const slimJobs = (jobs || []).slice(0, 20).map((j) => ({
      id: j.id,
      title: j.title,
      company: j.company,
      location: j.location,
      workMode: j.workMode,
      salaryText: j.salaryText,
      experience: j.experience,
      minYears: j.minYears,
      deadline: j.deadline,
      skills: j.skills,
      linkedinUrl: j.linkedinUrl || ""
    }));
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode,
        cv,
        jobs: slimJobs,
        history: history.slice(-10),
        userMessage
      })
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const err = new Error(errBody.error || `HTTP_${res.status}`);
      err.status = res.status;
      throw err;
    }
    const data = await res.json();
    if (data?.providerUsed === "none:fallback") return null;
    return data.content || "";
  }

  async function askAssistant({ settings, mode, cv, jobs, history, userMessage, interviewState, noDemo }) {
    const demo = () => {
      if (noDemo) throw new Error("NO_AI");
      const res = runDemoEngine({ mode, cv, jobs, userMessage, interviewState });
      // đã chọn server tự host mà câu hỏi nằm ngoài khả năng của nó thì nói ngắn gọn
      if (settings?.provider === "local" && res.text.startsWith("Mình chưa trả lời được")) {
        res.text = "Mình chưa trả lời được câu này. Bạn thử hỏi về việc làm, CV, phỏng vấn hoặc lương nhé. (Để trả lời sâu hơn, hãy bật model cho server bằng MODEL_MODE=gemini.)";
      }
      return res;
    };
    const provider = settings?.provider || "demo";
    const apiKey = (settings?.apiKey || "").trim();

    // Luật áp cho mọi chế độ, trước khi gọi bất kỳ model nào (thư giới thiệu do web tự soạn thì bỏ qua)
    const midInterview = interviewState?.active && !isOtherCommand(normalizeText(userMessage));
    const blocked = noDemo ? null : guardReply(userMessage, { history, mode, jobs, interviewActive: midInterview });
    if (blocked) return { text: blocked, recommendedJobIds: [], nextInterviewState: interviewState };

    if (provider === "cloud") {
      try {
        const rawResponse = await callCloudProxy({
          mode,
          cv,
          jobs,
          history,
          userMessage
        });
        if (rawResponse === null) return demo();
        const { cleanText, jobIds } = extractJobIdsFromText(rawResponse);
        return {
          text: cleanText,
          recommendedJobIds: jobIds,
          nextInterviewState: interviewState
        };
      } catch (err) {
        // Nếu server chưa cấu hình API key (503), chạy static-only (404/405), hoặc mở qua file:// -> fallback mượt sang Demo Engine
        if (
          window.location.protocol === "file:" ||
          err.status === 404 ||
          err.status === 405 ||
          err.status === 503 ||
          err.message === "NO_SERVER_KEY"
        ) {
          return demo();
        }
        throw err;
      }
    }

    const canCallRemote =
      provider === "local" || (provider !== "demo" && Boolean(apiKey));

    if (canCallRemote) {
      // server cần biết đang giữa phiên phỏng vấn để không coi câu trả lời là lệnh tìm việc
      const systemPrompt = buildSystemPrompt(midInterview ? "interview" : mode, cv, jobs, userMessage);
      let rawResponse = "";
      if (provider === "gemini") {
        rawResponse = await callGeminiAPI({
          apiKey,
          model: settings.model || "gemini-4-hydrogen",
          systemPrompt,
          history,
          userMessage
        });
      } else if (provider === "openai" || provider === "local") {
        const defaultBase =
          provider === "local" ? "http://localhost:8000/v1" : "https://api.openai.com/v1";
        rawResponse = await callOpenAIAPI({
          apiKey,
          model: settings.model || (provider === "local" ? "Qwen/Qwen2.5-3B-Instruct" : "gpt-6.3-astra"),
          baseUrl: settings.baseUrl || defaultBase,
          systemPrompt,
          history,
          userMessage
        });
      }
      if (rawResponse === null) return demo();
      const { cleanText, jobIds } = extractJobIdsFromText(rawResponse);
      return {
        text: cleanText,
        recommendedJobIds: jobIds,
        nextInterviewState: interviewState
      };
    }

    // Fallback về Smart Demo Engine
    return demo();
  }

  async function generateCoverLetter({ settings, job, cv }) {
    const provider = settings?.provider || "demo";
    const apiKey = (settings?.apiKey || "").trim();

    if (provider === "cloud" || provider === "local" || (provider !== "demo" && apiKey)) {
      const prompt = `Viết 1 thư giới thiệu (Cover Letter) ngắn gọn, chuyên nghiệp bằng tiếng Việt (khoảng 130-160 từ) để ứng viên "${cv.name || "tôi"}" ứng tuyển vị trí "${job.title}" tại công ty "${job.company}".
Kỹ năng ứng viên: ${cv.skills}. Kinh nghiệm: ${cv.experienceYears} năm. Tóm tắt: ${cv.experienceText}.
Yêu cầu công việc: ${job.requirements.join("; ")}.`;
      try {
        const res = await askAssistant({
          settings,
          mode: "general",
          cv,
          jobs: [job],
          history: [],
          userMessage: prompt,
          interviewState: { active: false, step: 0 },
          noDemo: true
        });
        return res.text;
      } catch (e) {
        console.warn("Fallback cover letter due to API error:", e);
      }
    }

    const cvSkills = parseSkills(cv.skills);
    const highlighted = cvSkills.slice(0, 4).join(", ") || job.skills.slice(0, 3).join(", ");
    return (
      `Kính gửi Bộ phận Tuyển dụng ${job.company},\n\n` +
      `Tôi tên là ${cv.name || "Ứng viên"}, với ${cv.experienceYears || 1} năm kinh nghiệm ở vị trí ${cv.title || job.title}. Tôi rất quan tâm đến cơ hội "${job.title}" tại ${job.company}.\n\n` +
      `Trong quá trình làm việc, tôi đã trực tiếp sử dụng các kỹ năng như ${highlighted} để triển khai các dự án thực tế và tối ưu hiệu suất công việc. Tôi tin rằng nền tảng chuyên môn cùng tinh thần chủ động của mình sẽ đóng góp tích cực vào mục tiêu sắp tới của đội ngũ.\n\n` +
      `Rất mong có cơ hội được trao đổi thêm trong buổi phỏng vấn.\n` +
      `Trân trọng,\n${cv.name || "Ứng viên"}`
    );
  }

  window.CareerAI = {
    computeJobMatch,
    askAssistant,
    generateCoverLetter,
    parseSkills,
    normalizeText
  };
})();
