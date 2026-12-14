(function () {
  const STORAGE_KEYS = {
    CV: "topcv_ai_cv_v1",
    SAVED: "topcv_ai_saved_v1",
    APPLIED: "topcv_ai_applied_v1",
    SETTINGS: "topcv_ai_settings_v1",
    CHAT: "topcv_ai_chat_v1"
  };

  const DEFAULT_CV = {
    name: "Nguyễn Minh Anh",
    title: "Frontend Developer (React / TypeScript)",
    email: "minhanh.dev@email.com",
    phone: "0912 345 678",
    location: "Hà Nội",
    experienceYears: "2",
    targetSalary: "22",
    skills: "React, TypeScript, JavaScript, HTML, CSS, Tailwind CSS, REST API, Git",
    summary:
      "Lập trình viên Frontend với 2 năm kinh nghiệm xây dựng ứng dụng web hiệu năng cao bằng React và TypeScript. Quan tâm đến trải nghiệm người dùng mượt mà, tối ưu tốc độ tải trang và code sạch dễ bảo trì.",
    experienceText:
      "- Công ty Công nghệ ABC (03/2024 - Nay): Phát triển 8 module portal khách hàng bằng React & TypeScript, giúp giảm 32% thời gian tải trang và phục vụ hơn 20.000 người dùng/tháng.\n- Startup XYZ (06/2023 - 02/2024): Cắt giao diện responsive từ Figma và tích hợp RESTful API cho hệ thống quản lý đơn hàng.",
    education: "Đại học Bách Khoa Hà Nội — Công nghệ Thông tin (2019 - 2023) | IELTS 6.5"
  };

  const MODE_TITLES = {
    general: "Tư vấn tổng hợp & Gợi ý việc làm",
    cv_review: "Đánh giá & Nâng cấp CV chuẩn ATS",
    interview: "Luyện phỏng vấn 1-1 cùng AI",
    roadmap: "Tư vấn lộ trình & Đàm phán lương"
  };

  let jobs = window.JOBS_DATA || [];

  const WELCOME_MESSAGE = {
    role: "assistant",
    text:
      "Xin chào! Mình là **Trợ lý Tuyển dụng AI**.\n\n" +
      `Mình đã đọc sẵn hồ sơ CV và danh sách **${jobs.length} việc làm đang tuyển** (từ LinkedIn & hệ thống). Bạn có thể nhờ mình:\n` +
      "- **Gợi ý việc làm phù hợp** theo kỹ năng, mức lương, địa điểm\n" +
      "- **Chấm điểm & sửa CV** chuẩn nhà tuyển dụng\n" +
      "- **Luyện phỏng vấn thử 1-1** theo vị trí bạn ứng tuyển\n" +
      "- **Tư vấn lộ trình & deal lương**",
    jobIds: []
  };

  const state = {
    activeTab: "jobs",
    chatMode: "general",
    isSendingChat: false,
    cloudConfigured: null,
    jobsSource: "fallback_cache",
    jobsWarning: null,
    isFetchingJobs: false,
    interviewState: { active: false, step: 0 },
    cv: loadJSON(STORAGE_KEYS.CV, DEFAULT_CV),
    savedIds: loadJSON(STORAGE_KEYS.SAVED, []),
    appliedList: loadJSON(STORAGE_KEYS.APPLIED, []),
    settings: loadJSON(STORAGE_KEYS.SETTINGS, {
      provider: window.location.protocol === "file:" ? "demo" : "cloud",
      model: "gemini-4-hydrogen",
      apiKey: "",
      baseUrl: "https://api.openai.com/v1"
    }),
    chatHistory: loadJSON(STORAGE_KEYS.CHAT, [WELCOME_MESSAGE])
  };

  // Đổi model mặc định cũ đã lưu trong trình duyệt sang model mới nhất
  const OLD_MODELS = {
    "gemini-2.5-flash": "gemini-4-hydrogen",
    "gemini-3.8-flash": "gemini-4-hydrogen",
    "gpt-4o-mini": "gpt-6.3-astra"
  };
  if (OLD_MODELS[state.settings.model]) state.settings.model = OLD_MODELS[state.settings.model];

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : structuredClone(fallback);
    } catch {
      return structuredClone(fallback);
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.warn("Storage write failed:", e);
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatRichText(text) {
    const escaped = escapeHtml(text);
    const lines = escaped.split("\n");
    let html = "";
    let inList = false;

    const inlineFormat = (line) =>
      line
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\*([^*]+)\*/g, "<em>$1</em>");

    lines.forEach((rawLine) => {
      const line = rawLine.trim();
      if (line.startsWith("- ") || line.startsWith("• ")) {
        if (!inList) {
          html += "<ul>";
          inList = true;
        }
        html += `<li>${inlineFormat(line.slice(2))}</li>`;
      } else {
        if (inList) {
          html += "</ul>";
          inList = false;
        }
        if (line.length > 0) {
          html += `<p>${inlineFormat(line)}</p>`;
        }
      }
    });

    if (inList) html += "</ul>";
    return html || "<p></p>";
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  // ---------------- NAVIGATION ----------------
  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    const targetView = document.getElementById(`view-${tabName}`);
    if (targetView) targetView.classList.add("active");

    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.nav === tabName);
    });

    // Ẩn widget chat nổi khi đã ở tab Trợ lý AI toàn màn hình
    const floatingContainer = document.getElementById("floatingAiContainer");
    floatingContainer.classList.toggle("hidden", tabName === "assistant");

    if (tabName === "saved") renderSavedAndApplied();
    if (tabName === "assistant") {
      renderContextSummary();
      scrollChatToBottom("mainChatMessages");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ---------------- JOBS BOARD ----------------
  function getFilteredJobs() {
    const keyword = window.CareerAI.normalizeText(
      document.getElementById("searchKeyword").value
    );
    const location = document.getElementById("searchLocation").value;
    const category = document.getElementById("filterCategory").value;
    const experience = document.getElementById("filterExperience").value;
    const minSalary = Number(document.getElementById("filterSalary").value || 0);
    const workMode = document.getElementById("filterWorkMode").value;
    const sortBy = document.getElementById("sortJobs").value;

    const list = jobs
      .map((job) => ({
        ...job,
        matchPct: window.CareerAI.computeJobMatch(job, state.cv)
      }))
      .filter((job) => {
        if (keyword) {
          const haystack = window.CareerAI.normalizeText(
            `${job.title} ${job.company} ${job.category} ${job.skills.join(" ")} ${job.summary}`
          );
          if (!haystack.includes(keyword)) return false;
        }
        if (location) {
          if (location === "Remote") {
            if (job.workMode !== "Remote" && job.location !== "Remote") return false;
          } else if (job.location !== location) {
            return false;
          }
        }
        if (category && job.category !== category) return false;
        if (experience && job.experience !== experience) return false;
        if (minSalary > 0 && job.salaryMax < minSalary) return false;
        if (workMode && job.workMode !== workMode) return false;
        return true;
      });

    list.sort((a, b) => {
      if (sortBy === "salary_desc") return b.salaryMax - a.salaryMax;
      if (sortBy === "newest") return a.postedDaysAgo - b.postedDaysAgo;
      return b.matchPct - a.matchPct;
    });

    return list;
  }

  function getMatchBadgeClass(pct) {
    if (pct >= 75) return "match-high";
    if (pct >= 55) return "match-mid";
    return "match-low";
  }

  function renderJobs() {
    const filtered = getFilteredJobs();
    document.getElementById("statTotalJobs").textContent = jobs.length;
    document.getElementById("filteredJobsCount").textContent = filtered.length;

    const grid = document.getElementById("jobsGrid");
    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="empty-state">
          <p>Không tìm thấy việc làm khớp với bộ lọc hiện tại.</p>
          <button class="btn btn-outline btn-sm" id="emptyResetBtn">Xóa bộ lọc</button>
        </div>
      `;
      document.getElementById("emptyResetBtn").addEventListener("click", resetFilters);
      return;
    }

    grid.innerHTML = filtered
      .map((job) => {
        const isSaved = state.savedIds.includes(job.id);
        const isApplied = state.appliedList.some((a) => a.jobId === job.id);
        return `
          <article class="job-card">
            <div>
              <div class="job-card-top">
                <div class="company-logo">${escapeHtml(job.companyLogo)}</div>
                <div class="job-title-wrap">
                  <h4 class="job-title" data-open-job="${job.id}">${escapeHtml(job.title)}</h4>
                  <div class="job-company">${escapeHtml(job.company)}</div>
                </div>
                <span class="match-badge ${getMatchBadgeClass(job.matchPct)}" title="Độ phù hợp dựa trên CV của bạn">
                  Hợp ${job.matchPct}%
                </span>
              </div>

              <div class="job-meta" style="margin-top: 12px;">
                ${job.source === "linkedin" ? `<span class="meta-pill linkedin-badge-inline">🔗 LinkedIn</span>` : ""}
                <span class="meta-pill salary">💰 ${escapeHtml(job.salaryText)}</span>
                <span class="meta-pill">📍 ${escapeHtml(job.location)}</span>
                <span class="meta-pill">${escapeHtml(job.workMode)}</span>
                <span class="meta-pill">${escapeHtml(job.experience)}</span>
              </div>

              <div class="job-skills" style="margin-top: 10px;">
                ${job.skills
                  .slice(0, 4)
                  .map((s) => `<span class="skill-tag">${escapeHtml(s)}</span>`)
                  .join("")}
              </div>
            </div>

            <div class="job-card-footer">
              <span class="muted-xs">Đăng ${job.postedDaysAgo} ngày trước</span>
              <div class="job-card-actions">
                <button class="btn btn-outline btn-xs save-btn ${isSaved ? "saved" : ""}" data-save-job="${job.id}">
                  ${isSaved ? "★ Đã lưu" : "☆ Lưu"}
                </button>
                <button class="btn btn-outline btn-xs" data-ask-job="${job.id}" title="Nhờ AI phân tích độ hợp với job này">
                  🤖 Hỏi AI
                </button>
                <button class="btn btn-primary btn-xs" data-apply-job="${job.id}">
                  ${isApplied ? "✓ Đã nộp" : "Ứng tuyển"}
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function resetFilters() {
    document.getElementById("searchKeyword").value = "";
    document.getElementById("searchLocation").value = "";
    document.getElementById("filterCategory").value = "";
    document.getElementById("filterExperience").value = "";
    document.getElementById("filterSalary").value = "0";
    document.getElementById("filterWorkMode").value = "";
    document.getElementById("sortJobs").value = "match";
    renderJobs();
  }

  function toggleSaveJob(jobId) {
    const idx = state.savedIds.indexOf(jobId);
    if (idx >= 0) {
      state.savedIds.splice(idx, 1);
      showToast("Đã bỏ lưu việc làm.");
    } else {
      state.savedIds.push(jobId);
      showToast("Đã lưu việc làm vào Hồ sơ của tôi.");
    }
    saveJSON(STORAGE_KEYS.SAVED, state.savedIds);
    updateSavedBadge();
    renderJobs();
    if (state.activeTab === "saved") renderSavedAndApplied();
  }

  function updateSavedBadge() {
    document.getElementById("savedCountBadge").textContent =
      state.savedIds.length + state.appliedList.length;
  }

  // ---------------- MODALS (JOB DETAIL & APPLY) ----------------
  function openModal(id) {
    document.getElementById(id).classList.remove("hidden");
  }

  function closeModal(id) {
    document.getElementById(id).classList.add("hidden");
  }

  function openJobDetail(jobId) {
    const job = jobs.find((j) => j.id === jobId);
    if (!job) return;
    const matchPct = window.CareerAI.computeJobMatch(job, state.cv);
    const isSaved = state.savedIds.includes(job.id);
    const isApplied = state.appliedList.some((a) => a.jobId === job.id);

    document.getElementById("jobDetailContent").innerHTML = `
      <div class="job-detail-header">
        <div class="company-logo" style="width:60px;height:60px;font-size:1.1rem;">${escapeHtml(job.companyLogo)}</div>
        <div style="flex:1;">
          <h2 style="margin:0 0 4px;font-size:1.3rem;">${escapeHtml(job.title)}</h2>
          <div style="font-weight:600;color:var(--text-muted);margin-bottom:10px;">
            ${escapeHtml(job.company)} • ${escapeHtml(job.category)}
          </div>
          <div class="job-meta">
            <span class="meta-pill salary">💰 ${escapeHtml(job.salaryText)}</span>
            <span class="meta-pill">📍 ${escapeHtml(job.location)} (${escapeHtml(job.workMode)})</span>
            <span class="meta-pill">🎯 ${escapeHtml(job.experience)}</span>
            <span class="meta-pill">⏳ Hạn nộp: ${escapeHtml(job.deadline)}</span>
            <span class="match-badge ${getMatchBadgeClass(matchPct)}">Hợp CV ${matchPct}%</span>
          </div>
        </div>
      </div>

      <div class="job-detail-section">
        <h4>Tổng quan vị trí</h4>
        <p style="margin:0;font-size:0.93rem;">${escapeHtml(job.summary)}</p>
      </div>

      <div class="job-detail-section">
        <h4>Mô tả công việc</h4>
        <ul>${job.description.map((d) => `<li>${escapeHtml(d)}</li>`).join("")}</ul>
      </div>

      <div class="job-detail-section">
        <h4>Yêu cầu ứng viên</h4>
        <ul>${job.requirements.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}</ul>
      </div>

      <div class="job-detail-section">
        <h4>Quyền lợi</h4>
        <ul>${job.benefits.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>
      </div>

      <div class="job-detail-section">
        <h4>Kỹ năng liên quan</h4>
        <div class="job-skills">
          ${job.skills.map((s) => `<span class="skill-tag">${escapeHtml(s)}</span>`).join("")}
        </div>
      </div>

      <div class="modal-footer" style="border-top:1px solid var(--border);padding-top:16px;">
        <button class="btn btn-outline" id="modalSaveJobBtn">
          ${isSaved ? "★ Bỏ lưu" : "☆ Lưu tin"}
        </button>
        ${
          job.linkedinUrl
            ? `<a class="btn btn-outline" href="${escapeHtml(job.linkedinUrl)}" target="_blank" rel="noopener noreferrer">🔗 Xem trên LinkedIn ↗</a>`
            : ""
        }
        <button class="btn btn-outline" id="modalAskAiJobBtn">
          🤖 Hỏi AI phân tích job này
        </button>
        <button class="btn btn-primary" id="modalApplyJobBtn">
          ${isApplied ? "Ứng tuyển lại" : "Ứng tuyển ngay"}
        </button>
      </div>
    `;

    document.getElementById("modalSaveJobBtn").addEventListener("click", () => {
      toggleSaveJob(job.id);
      openJobDetail(job.id);
    });
    document.getElementById("modalAskAiJobBtn").addEventListener("click", () => {
      closeModal("jobDetailModal");
      askAiAboutJob(job);
    });
    document.getElementById("modalApplyJobBtn").addEventListener("click", () => {
      closeModal("jobDetailModal");
      openApplyModal(job.id);
    });

    openModal("jobDetailModal");
  }

  function openApplyModal(jobId) {
    const job = jobs.find((j) => j.id === jobId);
    if (!job) return;
    document.getElementById("applyJobId").value = job.id;
    document.getElementById("applyJobTitle").textContent = job.title;
    document.getElementById("applyCompanyName").textContent = `${job.company} • ${job.location} • ${job.salaryText}`;
    document.getElementById("applyFullName").value = state.cv.name || "";
    document.getElementById("applyEmail").value = state.cv.email || "";
    document.getElementById("applyPhone").value = state.cv.phone || "";
    document.getElementById("applyCoverLetter").value = "";
    openModal("applyModal");
  }

  async function handleGenerateCoverLetter() {
    const jobId = document.getElementById("applyJobId").value;
    const job = jobs.find((j) => j.id === jobId);
    if (!job) return;
    const btn = document.getElementById("generateCoverLetterBtn");
    btn.disabled = true;
    btn.textContent = "Đang viết...";
    try {
      const letter = await window.CareerAI.generateCoverLetter({
        settings: state.settings,
        job,
        cv: state.cv
      });
      document.getElementById("applyCoverLetter").value = letter;
    } finally {
      btn.disabled = false;
      btn.textContent = "✨ AI viết hộ thư";
    }
  }

  function handleApplySubmit(e) {
    e.preventDefault();
    const jobId = document.getElementById("applyJobId").value;
    const job = jobs.find((j) => j.id === jobId);
    if (!job) return;

    const entry = {
      jobId: job.id,
      title: job.title,
      company: job.company,
      salaryText: job.salaryText,
      appliedAt: new Date().toLocaleString("vi-VN"),
      applicantName: document.getElementById("applyFullName").value.trim()
    };

    state.appliedList = [entry, ...state.appliedList.filter((a) => a.jobId !== jobId)];
    saveJSON(STORAGE_KEYS.APPLIED, state.appliedList);
    updateSavedBadge();
    renderJobs();
    closeModal("applyModal");
    showToast("Bản demo: hồ sơ chỉ lưu trên trình duyệt, chưa gửi tới công ty.");
  }

  // ---------------- SAVED & APPLIED VIEW ----------------
  function renderSavedAndApplied() {
    document.getElementById("appliedListCount").textContent = state.appliedList.length;
    document.getElementById("savedListCount").textContent = state.savedIds.length;

    const appliedEl = document.getElementById("appliedJobsList");
    if (state.appliedList.length === 0) {
      appliedEl.innerHTML = `<div class="empty-state">Bạn chưa ứng tuyển công việc nào.</div>`;
    } else {
      appliedEl.innerHTML = state.appliedList
        .map(
          (item) => `
            <div class="chat-job-mini">
              <div>
                <strong>${escapeHtml(item.title)}</strong>
                <div class="muted-xs">${escapeHtml(item.company)} • ${escapeHtml(item.salaryText)}</div>
                <div class="muted-xs">Đã nộp lúc: ${escapeHtml(item.appliedAt)}</div>
              </div>
              <button class="btn btn-outline btn-xs" data-open-job="${item.jobId}">Xem tin</button>
            </div>
          `
        )
        .join("");
    }

    const savedEl = document.getElementById("savedJobsList");
    const savedJobs = state.savedIds
      .map((id) => jobs.find((j) => j.id === id))
      .filter(Boolean);

    if (savedJobs.length === 0) {
      savedEl.innerHTML = `<div class="empty-state">Bạn chưa lưu việc làm nào.</div>`;
    } else {
      savedEl.innerHTML = savedJobs
        .map(
          (job) => `
            <div class="chat-job-mini">
              <div>
                <strong>${escapeHtml(job.title)}</strong>
                <div class="muted-xs">${escapeHtml(job.company)} • ${escapeHtml(job.location)} • ${escapeHtml(job.salaryText)}</div>
              </div>
              <div class="flex-row">
                <button class="btn btn-outline btn-xs" data-save-job="${job.id}">Bỏ lưu</button>
                <button class="btn btn-primary btn-xs" data-open-job="${job.id}">Chi tiết</button>
              </div>
            </div>
          `
        )
        .join("");
    }
  }

  // ---------------- CV BUILDER ----------------
  function syncCvFormFromState() {
    document.getElementById("cvName").value = state.cv.name || "";
    document.getElementById("cvTitle").value = state.cv.title || "";
    document.getElementById("cvEmail").value = state.cv.email || "";
    document.getElementById("cvPhone").value = state.cv.phone || "";
    document.getElementById("cvLocation").value = state.cv.location || "";
    document.getElementById("cvExperienceYears").value = state.cv.experienceYears || "0";
    document.getElementById("cvTargetSalary").value = state.cv.targetSalary || "";
    document.getElementById("cvSkills").value = state.cv.skills || "";
    document.getElementById("cvSummary").value = state.cv.summary || "";
    document.getElementById("cvExperienceText").value = state.cv.experienceText || "";
    document.getElementById("cvEducation").value = state.cv.education || "";
    renderCvPreview();
  }

  function readCvFormToState() {
    state.cv = {
      name: document.getElementById("cvName").value,
      title: document.getElementById("cvTitle").value,
      email: document.getElementById("cvEmail").value,
      phone: document.getElementById("cvPhone").value,
      location: document.getElementById("cvLocation").value,
      experienceYears: document.getElementById("cvExperienceYears").value,
      targetSalary: document.getElementById("cvTargetSalary").value,
      skills: document.getElementById("cvSkills").value,
      summary: document.getElementById("cvSummary").value,
      experienceText: document.getElementById("cvExperienceText").value,
      education: document.getElementById("cvEducation").value
    };
    saveJSON(STORAGE_KEYS.CV, state.cv);
    renderCvPreview();
    renderJobs();
    renderContextSummary();
  }

  function renderCvPreview() {
    document.getElementById("previewName").textContent = state.cv.name || "Họ và tên của bạn";
    document.getElementById("previewTitle").textContent = state.cv.title || "Vị trí ứng tuyển";
    document.getElementById("previewEmail").textContent = state.cv.email || "email@domain.com";
    document.getElementById("previewPhone").textContent = state.cv.phone || "Số điện thoại";
    document.getElementById("previewLocation").textContent = state.cv.location || "Địa điểm";
    document.getElementById("previewSummary").textContent =
      state.cv.summary || "Chưa có mục tiêu nghề nghiệp.";
    document.getElementById("previewExperience").textContent =
      state.cv.experienceText || "Chưa cập nhật kinh nghiệm làm việc.";
    document.getElementById("previewEducation").textContent =
      state.cv.education || "Chưa cập nhật học vấn.";

    const skills = window.CareerAI.parseSkills(state.cv.skills);
    document.getElementById("previewSkills").innerHTML = skills.length
      ? skills.map((s) => `<span>${escapeHtml(s)}</span>`).join("")
      : `<span style="background:#f3f4f6;color:#6b7280;">Chưa có kỹ năng</span>`;
  }

  // ---------------- AI CHATBOT CONTROLLER ----------------
  function renderContextSummary() {
    const el = document.getElementById("aiContextSummary");
    if (!el) return;
    const skills = window.CareerAI.parseSkills(state.cv.skills).slice(0, 5).join(", ");
    el.innerHTML = `
      <div><strong>Hồ sơ:</strong> ${escapeHtml(state.cv.name || "Chưa đặt tên")}</div>
      <div><strong>Mục tiêu:</strong> ${escapeHtml(state.cv.title || "Chưa đặt")} (${escapeHtml(state.cv.experienceYears || 0)} năm KN)</div>
      <div><strong>Kỹ năng:</strong> ${escapeHtml(skills || "Chưa có")}</div>
    `;
  }

  function renderEngineBadges() {
    const provider = state.settings.provider || "demo";
    let isLive = false;
    let label = "Chế độ Demo";

    if (provider === "cloud") {
      if (state.cloudConfigured === true) {
        isLive = true;
        label = "Cloud AI Server";
      } else if (state.cloudConfigured === false) {
        isLive = false;
        label = "Chế độ Demo (Chưa gắn Key)";
      } else {
        isLive = true;
        label = "Cloud AI Server";
      }
    } else if (provider === "local") {
      isLive = true;
      label = "Server tự host";
    } else if (provider !== "demo" && Boolean((state.settings.apiKey || "").trim())) {
      isLive = true;
      label =
        provider === "gemini"
          ? `Gemini (${state.settings.model || "gemini-4-hydrogen"})`
          : `OpenAI (${state.settings.model || "gpt-6.3-astra"})`;
    }

    const badge = document.getElementById("aiModeBadge");
    badge.textContent = label;
    badge.className = `status-pill ${isLive ? "live" : "demo"}`;

    document.getElementById("assistantEngineStatus").textContent = isLive
      ? `Đang kết nối ${label}`
      : "Đang chạy chế độ Demo thông minh";
    document.getElementById("floatingEngineLabel").textContent = label;
  }

  function jobsApiBaseUrl() {
    if (window.location.protocol !== "file:") return "/api/jobs";
    if (state.settings.provider === "local") {
      const base = (state.settings.baseUrl || "http://localhost:8000/v1").replace(/\/v1\/?$/, "");
      return `${base}/api/jobs`;
    }
    return null;
  }

  function renderJobsSourceBadge() {
    const badge = document.getElementById("jobsSourceBadge");
    const banner = document.getElementById("jobsSourceBanner");
    if (!badge) return;
    if (state.isFetchingJobs) {
      badge.textContent = "Đang gọi LinkedIn...";
      badge.className = "linkedin-source-pill loading";
      return;
    }
    if (state.jobsSource === "linkedin_live") {
      badge.textContent = "🔗 Nguồn: LinkedIn Live";
      badge.className = "linkedin-source-pill live";
      if (banner) {
        banner.innerHTML = 'Đang hiển thị tin tuyển dụng gọi trực tiếp từ <strong>LinkedIn</strong>.';
      }
    } else {
      badge.textContent = "📦 Nguồn: Dữ liệu dự phòng";
      badge.className = "linkedin-source-pill fallback";
      if (banner) {
        banner.innerHTML =
          'Việc làm ưu tiên gọi từ <strong>LinkedIn</strong> (hiện đang dùng dữ liệu dự phòng khi ngoại tuyến hoặc LinkedIn giới hạn truy cập).';
      }
    }
  }

  async function syncJobsFromLinkedIn({ refresh = false, silent = false } = {}) {
    const endpoint = jobsApiBaseUrl();
    if (!endpoint || state.isFetchingJobs) {
      renderJobsSourceBadge();
      return;
    }
    state.isFetchingJobs = true;
    renderJobsSourceBadge();
    try {
      const kw = document.getElementById("searchKeyword")?.value?.trim() || "";
      const loc = document.getElementById("searchLocation")?.value?.trim() || "Vietnam";
      const workMode = document.getElementById("filterWorkMode")?.value?.trim() || "";
      const experience = document.getElementById("filterExperience")?.value?.trim() || "";
      const qs = new URLSearchParams({ location: loc, limit: "16" });
      if (kw) qs.set("keywords", kw);
      if (workMode) qs.set("workMode", workMode);
      if (experience) qs.set("experience", experience);
      if (refresh) qs.set("refresh", "1");

      const res = await fetch(`${endpoint}?${qs.toString()}`);
      if (!res.ok) throw new Error(`HTTP_${res.status}`);
      const data = await res.json();
      if (Array.isArray(data?.jobs) && data.jobs.length > 0) {
        jobs = data.jobs;
        state.jobsSource = data.source || "fallback_cache";
        state.jobsWarning = data.warning || null;
        renderJobs();
        if (!silent) {
          showToast(
            state.jobsSource === "linkedin_live"
              ? `Đã đồng bộ ${jobs.length} việc làm mới nhất từ LinkedIn.`
              : "Không kết nối được LinkedIn trực tiếp — đang hiển thị dữ liệu dự phòng."
          );
        }
      }
    } catch (err) {
      console.warn("LinkedIn sync skipped:", err);
      state.jobsSource = "fallback_cache";
    } finally {
      state.isFetchingJobs = false;
      renderJobsSourceBadge();
    }
  }

  async function checkCloudStatus() {
    if (window.location.protocol === "file:") {
      state.cloudConfigured = false;
      renderEngineBadges();
      return;
    }
    try {
      const res = await fetch("/api/chat", { method: "GET" });
      if (!res.ok) {
        state.cloudConfigured = false;
      } else {
        const data = await res.json();
        state.cloudConfigured = Boolean(data?.configured);
      }
    } catch {
      state.cloudConfigured = false;
    }
    renderEngineBadges();
  }

  function renderJobMiniCards(jobIds) {
    if (!jobIds || jobIds.length === 0) return "";
    const matchedJobs = jobIds
      .map((id) => jobs.find((j) => j.id === id))
      .filter(Boolean);
    if (matchedJobs.length === 0) return "";

    return `
      <div class="chat-job-cards">
        ${matchedJobs
          .map((job) => {
            const pct = window.CareerAI.computeJobMatch(job, state.cv);
            return `
              <div class="chat-job-mini">
                <div style="min-width:0;">
                  <strong style="font-size:0.86rem;display:block;">${escapeHtml(job.title)}</strong>
                  <span class="muted-xs">${escapeHtml(job.company)} • ${escapeHtml(job.salaryText)} • Hợp ${pct}%</span>
                </div>
                <button class="btn btn-primary btn-xs" data-open-job="${job.id}">Xem job</button>
              </div>
            `;
          })
          .join("")}
      </div>
    `;
  }

  function renderMessagesInto(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = state.chatHistory
      .map((msg) => {
        const isAssistant = msg.role === "assistant";
        return `
          <div class="msg-row ${isAssistant ? "assistant" : "user"}">
            ${isAssistant ? `<div class="ai-avatar sm">AI</div>` : ""}
            <div class="msg-bubble">
              ${isAssistant ? formatRichText(msg.text) : `<p>${escapeHtml(msg.text)}</p>`}
              ${isAssistant ? renderJobMiniCards(msg.jobIds) : ""}
            </div>
          </div>
        `;
      })
      .join("");

    scrollChatToBottom(containerId);
  }

  function renderAllChatPanels() {
    renderMessagesInto("mainChatMessages");
    renderMessagesInto("floatingChatMessages");
  }

  function scrollChatToBottom(containerId) {
    const el = document.getElementById(containerId);
    if (el) el.scrollTop = el.scrollHeight;
  }

  function setChatMode(mode) {
    state.chatMode = mode;
    document.querySelectorAll(".mode-card").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.chatMode === mode);
    });
    document.getElementById("activeChatModeTitle").textContent =
      MODE_TITLES[mode] || MODE_TITLES.general;
  }

  function friendlyError(err) {
    const detail = String(err?.message || "");
    if (/429|RATE_LIMITED|quota/i.test(detail)) return "Bạn gửi hơi nhanh hoặc đã hết hạn mức. Đợi một phút rồi thử lại.";
    if (/404|no longer available/i.test(detail)) return "Model đang chọn không còn dùng được. Hãy đổi tên model.";
    if (/401|403|API key/i.test(detail)) return "API key không hợp lệ hoặc không có quyền.";
    if (/TOO_LARGE|413/.test(detail)) return "Nội dung quá dài, bạn rút ngắn rồi gửi lại.";
    if (/Failed to fetch|NetworkError/i.test(detail)) return "Không kết nối được. Kiểm tra mạng, hoặc server tự host đã chạy chưa.";
    return "Dịch vụ AI đang gặp lỗi, bạn thử lại sau.";
  }

  async function sendChatMessage(text, options = {}) {
    const trimmed = (text || "").trim();
    if (!trimmed || state.isSendingChat) return;

    if (options.mode) setChatMode(options.mode);
    if (options.openAssistantTab) switchTab("assistant");

    state.isSendingChat = true;
    const displayUserText = options.displayText || trimmed;

    state.chatHistory.push({
      role: "user",
      text: displayUserText,
      jobIds: []
    });
    state.chatHistory.push({
      role: "assistant",
      text: "Đang phân tích hồ sơ và dữ liệu việc làm...",
      jobIds: []
    });
    renderAllChatPanels();

    try {
      const historyWithoutPending = state.chatHistory.slice(0, -2);
      const result = await window.CareerAI.askAssistant({
        settings: state.settings,
        mode: state.chatMode,
        cv: state.cv,
        jobs,
        history: historyWithoutPending,
        userMessage: trimmed,
        interviewState: state.interviewState
      });

      state.interviewState = result.nextInterviewState || state.interviewState;
      state.chatHistory[state.chatHistory.length - 1] = {
        role: "assistant",
        text: result.text,
        jobIds: result.recommendedJobIds || []
      };
    } catch (err) {
      state.chatHistory[state.chatHistory.length - 1] = {
        role: "assistant",
        text:
          `⚠️ ${friendlyError(err)}\n\n` +
          `Bạn có thể kiểm tra lại **API Key / Model** trong mục **Cài đặt AI**, hoặc chuyển sang **Chế độ Demo thông minh** để dùng ngay không cần key.`,
        jobIds: []
      };
    } finally {
      state.isSendingChat = false;
      saveJSON(STORAGE_KEYS.CHAT, state.chatHistory.slice(-30));
      renderAllChatPanels();
    }
  }

  function askAiAboutJob(job) {
    switchTab("assistant");
    setChatMode("general");
    sendChatMessage(
      `Hãy phân tích mức độ phù hợp của CV hiện tại với công việc [${job.id}] "${job.title}" tại "${job.company}", chỉ ra kỹ năng còn thiếu và mẹo ứng tuyển.`,
      {
        displayText: `Phân tích độ phù hợp của tôi với job "${job.title}" tại ${job.company}`
      }
    );
  }

  // ---------------- SETTINGS ----------------
  function openSettingsModal() {
    const providerEl = document.getElementById("aiProviderSelect");
    const modelEl = document.getElementById("aiModelInput");
    const keyEl = document.getElementById("aiApiKeyInput");
    const baseEl = document.getElementById("aiBaseUrlInput");

    providerEl.value = state.settings.provider || "demo";
    modelEl.value = state.settings.model || "gemini-4-hydrogen";
    keyEl.value = state.settings.apiKey || "";
    baseEl.value = state.settings.baseUrl || "https://api.openai.com/v1";
    toggleSettingsFields();
    openModal("settingsModal");
  }

  function toggleSettingsFields() {
    const provider = document.getElementById("aiProviderSelect").value;
    const apiGroup = document.getElementById("apiFieldsGroup");
    const apiKeyGroup = document.getElementById("apiKeyGroup");
    const openaiGroup = document.getElementById("openaiBaseUrlGroup");
    const modelInput = document.getElementById("aiModelInput");
    const baseInput = document.getElementById("aiBaseUrlInput");

    apiGroup.classList.toggle("hidden", provider === "demo" || provider === "cloud");
    apiKeyGroup.classList.toggle("hidden", provider === "local");
    openaiGroup.classList.toggle("hidden", provider !== "openai" && provider !== "local");

    if (provider === "gemini") {
      if (!modelInput.value || modelInput.value === "gpt-6.3-astra" || modelInput.value === "Qwen/Qwen2.5-3B-Instruct") {
        modelInput.value = "gemini-4-hydrogen";
      }
    } else if (provider === "openai") {
      if (!modelInput.value || modelInput.value === "gemini-4-hydrogen" || modelInput.value === "gemini-3.8-flash" || modelInput.value === "Qwen/Qwen2.5-3B-Instruct") {
        modelInput.value = "gpt-6.3-astra";
      }
      if (!baseInput.value || baseInput.value.includes("localhost:8000")) {
        baseInput.value = "https://api.openai.com/v1";
      }
    } else if (provider === "local") {
      if (!modelInput.value || modelInput.value === "gemini-4-hydrogen" || modelInput.value === "gemini-3.8-flash" || modelInput.value === "gpt-6.3-astra") {
        modelInput.value = "Qwen/Qwen2.5-3B-Instruct";
      }
      if (!baseInput.value || baseInput.value.includes("api.openai.com")) {
        baseInput.value = "http://localhost:8000/v1";
      }
    }
  }

  function handleSaveSettings(e) {
    e.preventDefault();
    const provider = document.getElementById("aiProviderSelect").value;
    const defaultBase = provider === "local" ? "http://localhost:8000/v1" : "https://api.openai.com/v1";
    state.settings = {
      provider,
      model: document.getElementById("aiModelInput").value.trim(),
      apiKey: document.getElementById("aiApiKeyInput").value.trim(),
      baseUrl: document.getElementById("aiBaseUrlInput").value.trim() || defaultBase
    };
    saveJSON(STORAGE_KEYS.SETTINGS, state.settings);
    renderEngineBadges();
    closeModal("settingsModal");
    showToast("Đã lưu cấu hình Trợ lý AI.");
  }

  // ---------------- EVENT BINDINGS ----------------
  function bindEvents() {
    // Nav tabs
    document.addEventListener("click", (e) => {
      const navTarget = e.target.closest("[data-nav]");
      if (navTarget) {
        e.preventDefault();
        switchTab(navTarget.dataset.nav);
        return;
      }

      const openJobBtn = e.target.closest("[data-open-job]");
      if (openJobBtn) {
        openJobDetail(openJobBtn.dataset.openJob);
        return;
      }

      const saveBtn = e.target.closest("[data-save-job]");
      if (saveBtn) {
        toggleSaveJob(saveBtn.dataset.saveJob);
        return;
      }

      const applyBtn = e.target.closest("[data-apply-job]");
      if (applyBtn) {
        openApplyModal(applyBtn.dataset.applyJob);
        return;
      }

      const askJobBtn = e.target.closest("[data-ask-job]");
      if (askJobBtn) {
        const job = jobs.find((j) => j.id === askJobBtn.dataset.askJob);
        if (job) askAiAboutJob(job);
        return;
      }

      const closeModalBtn = e.target.closest("[data-close-modal]");
      if (closeModalBtn) {
        closeModal(closeModalBtn.dataset.closeModal);
        return;
      }

      if (e.target.classList.contains("modal-backdrop")) {
        e.target.classList.add("hidden");
      }
    });

    // Search & Filters
    document.getElementById("jobSearchForm").addEventListener("submit", (e) => {
      e.preventDefault();
      renderJobs();
      syncJobsFromLinkedIn({ refresh: true, silent: true });
    });
    document.getElementById("syncLinkedInBtn").addEventListener("click", () => {
      syncJobsFromLinkedIn({ refresh: true, silent: false });
    });
    document.getElementById("searchKeyword").addEventListener("input", renderJobs);
    [
      "searchLocation",
      "filterCategory",
      "filterExperience",
      "filterSalary",
      "filterWorkMode",
      "sortJobs"
    ].forEach((id) => {
      document.getElementById(id).addEventListener("change", renderJobs);
    });
    document.getElementById("resetFiltersBtn").addEventListener("click", resetFilters);

    // Hero AI shortcuts
    document.querySelectorAll("[data-ai-prompt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const prompt = btn.dataset.aiPrompt;
        const mode = prompt.includes("CV")
          ? "cv_review"
          : prompt.includes("phỏng vấn")
          ? "interview"
          : "general";
        sendChatMessage(prompt, { mode, openAssistantTab: true });
      });
    });

    document.getElementById("heroAskAiBtn").addEventListener("click", () => {
      switchTab("assistant");
    });

    // CV Builder
    document.getElementById("cvForm").addEventListener("input", readCvFormToState);
    document.getElementById("cvExperienceYears").addEventListener("change", readCvFormToState);
    document.getElementById("fillSampleCvBtn").addEventListener("click", () => {
      state.cv = structuredClone(DEFAULT_CV);
      saveJSON(STORAGE_KEYS.CV, state.cv);
      syncCvFormFromState();
      renderJobs();
      renderContextSummary();
      showToast("Đã điền thông tin CV mẫu.");
    });
    document.getElementById("askAiReviewCvBtn").addEventListener("click", () => {
      readCvFormToState();
      sendChatMessage("Hãy chấm điểm CV hiện tại của tôi, chỉ ra lỗi thiếu sót và viết lại 1 mục kinh nghiệm ấn tượng hơn.", {
        mode: "cv_review",
        openAssistantTab: true
      });
    });
    document.getElementById("printCvBtn").addEventListener("click", () => {
      window.print();
    });

    // Assistant modes & suggestions
    document.querySelectorAll(".mode-card").forEach((card) => {
      card.addEventListener("click", () => setChatMode(card.dataset.chatMode));
    });
    document.querySelectorAll("[data-quick-msg]").forEach((btn) => {
      btn.addEventListener("click", () => sendChatMessage(btn.dataset.quickMsg));
    });
    document.getElementById("clearChatBtn").addEventListener("click", () => {
      state.chatHistory = [WELCOME_MESSAGE];
      state.interviewState = { active: false, step: 0 };
      saveJSON(STORAGE_KEYS.CHAT, state.chatHistory);
      renderAllChatPanels();
      showToast("Đã làm mới cuộc trò chuyện.");
    });

    // Main chat form
    const mainInput = document.getElementById("mainChatInput");
    document.getElementById("mainChatForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const val = mainInput.value;
      if (!val.trim()) return;
      mainInput.value = "";
      sendChatMessage(val);
    });
    mainInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        document.getElementById("mainChatForm").requestSubmit();
      }
    });

    // Floating chat widget
    const floatingWindow = document.getElementById("floatingChatWindow");
    document.getElementById("floatingAiFab").addEventListener("click", () => {
      floatingWindow.classList.toggle("hidden");
      scrollChatToBottom("floatingChatMessages");
    });
    document.getElementById("closeFloatingChatBtn").addEventListener("click", () => {
      floatingWindow.classList.add("hidden");
    });
    document.getElementById("expandChatBtn").addEventListener("click", () => {
      floatingWindow.classList.add("hidden");
      switchTab("assistant");
    });
    document.getElementById("floatingChatForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("floatingChatInput");
      const val = input.value;
      if (!val.trim()) return;
      input.value = "";
      sendChatMessage(val);
    });

    // Apply form
    document.getElementById("generateCoverLetterBtn").addEventListener("click", handleGenerateCoverLetter);
    document.getElementById("applyForm").addEventListener("submit", handleApplySubmit);

    // Settings
    document.getElementById("openSettingsBtn").addEventListener("click", openSettingsModal);
    document.getElementById("chatSettingsShortcut").addEventListener("click", openSettingsModal);
    document.getElementById("aiProviderSelect").addEventListener("change", toggleSettingsFields);
    document.getElementById("aiSettingsForm").addEventListener("submit", handleSaveSettings);
  }

  // ---------------- INIT ----------------
  function init() {
    syncCvFormFromState();
    renderJobs();
    renderJobsSourceBadge();
    updateSavedBadge();
    renderEngineBadges();
    renderContextSummary();
    renderAllChatPanels();
    bindEvents();
    checkCloudStatus();
    syncJobsFromLinkedIn({ silent: true });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
