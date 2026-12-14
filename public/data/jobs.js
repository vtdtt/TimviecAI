// Dữ liệu việc làm mẫu thực tế tại Việt Nam (gắn vào window.JOBS_DATA để chạy trực tiếp qua file:// hoặc HTTP)
window.JOBS_DATA = [
  {
    id: "job-01",
    title: "Frontend Developer (React / TypeScript)",
    company: "FPT Smart Cloud",
    companyLogo: "FSC",
    category: "IT - Phần mềm",
    location: "Hà Nội",
    workMode: "Hybrid",
    experience: "Middle",
    minYears: 2,
    salaryText: "20 - 32 triệu",
    salaryMin: 20,
    salaryMax: 32,
    postedDaysAgo: 1,
    deadline: "30/12/2026",
    skills: ["React", "TypeScript", "JavaScript", "Tailwind CSS", "REST API", "Git"],
    summary:
      "Phát triển giao diện Portal quản trị Cloud hiệu năng cao phục vụ hàng chục nghìn khách hàng doanh nghiệp.",
    description: [
      "Xây dựng và tối ưu các module web bằng React, TypeScript và Tailwind CSS.",
      "Phối hợp chặt chẽ với UI/UX Designer và Backend Team để hoàn thiện luồng sản phẩm.",
      "Cải thiện tốc độ tải trang (Core Web Vitals), viết unit test và review code cùng đồng đội."
    ],
    requirements: [
      "Từ 2 năm kinh nghiệm làm việc thực tế với ReactJS và TypeScript.",
      "Nắm vững HTML5, CSS3, responsive design và tối ưu hiệu năng trình duyệt.",
      "Có kinh nghiệm làm việc với RESTful API, Git flow và Agile/Scrum."
    ],
    benefits: [
      "Thưởng tháng 13, thưởng hiệu suất KPI 2 lần/năm.",
      "Làm việc Hybrid 2 ngày/tuần tại nhà, trang bị MacBook Pro.",
      "Bảo hiểm sức khỏe cao cấp cho bản thân và người thân."
    ]
  },
  {
    id: "job-02",
    title: "Fresher / Junior Frontend Developer",
    company: "Tiki Tech",
    companyLogo: "TK",
    category: "IT - Phần mềm",
    location: "TP. Hồ Chí Minh",
    workMode: "Onsite",
    experience: "Intern / Fresher",
    minYears: 0,
    salaryText: "11 - 16 triệu",
    salaryMin: 11,
    salaryMax: 16,
    postedDaysAgo: 2,
    deadline: "25/12/2026",
    skills: ["HTML", "CSS", "JavaScript", "React", "Git"],
    summary:
      "Tham gia phát triển các tính năng thương mại điện tử và chiến dịch Flash Sale phục vụ hàng triệu lượt truy cập.",
    description: [
      "Cắt giao diện chuẩn pixel từ Figma sang HTML/CSS/React.",
      "Tham gia xây dựng các landing page chiến dịch khuyến mãi và tối ưu hiển thị mobile.",
      "Được mentor 1-1 bởi Senior Frontend Engineer trong 3 tháng đầu."
    ],
    requirements: [
      "Có kiến thức nền tảng vững về HTML, CSS, JavaScript ES6+ và React cơ bản.",
      "Đã từng làm ít nhất 1-2 dự án cá nhân hoặc đồ án web thực tế.",
      "Tinh thần học hỏi nhanh, chủ động giao tiếp trong nhóm."
    ],
    benefits: [
      "Lộ trình lên Junior/Middle rõ ràng sau mỗi 6 tháng.",
      "Phụ cấp ăn trưa, gửi xe, trà cà phê miễn phí tại văn phòng.",
      "15 ngày phép năm và gói khám sức khỏe định kỳ."
    ]
  },
  {
    id: "job-03",
    title: "Backend Node.js / NestJS Engineer",
    company: "MoMo Fintech",
    companyLogo: "MM",
    category: "IT - Phần mềm",
    location: "TP. Hồ Chí Minh",
    workMode: "Hybrid",
    experience: "Middle",
    minYears: 2,
    salaryText: "25 - 40 triệu",
    salaryMin: 25,
    salaryMax: 40,
    postedDaysAgo: 1,
    deadline: "05/01/2027",
    skills: ["Node.js", "TypeScript", "NestJS", "PostgreSQL", "Redis", "Docker"],
    summary:
      "Thiết kế và vận hành các dịch vụ microservices xử lý giao dịch thanh toán có độ tin cậy cao.",
    description: [
      "Phát triển API và microservices bằng Node.js / NestJS và TypeScript.",
      "Tối ưu truy vấn PostgreSQL, thiết kế cơ chế caching với Redis và message queue.",
      "Đảm bảo tính bảo mật, logging, monitoring cho hệ thống tài chính."
    ],
    requirements: [
      "Từ 2 năm kinh nghiệm Backend với Node.js hoặc TypeScript.",
      "Thành thạo SQL (PostgreSQL/MySQL), Redis và Docker.",
      "Tư duy hệ thống tốt, hiểu về thiết kế API an toàn và xử lý đồng thời."
    ],
    benefits: [
      "Thu nhập cạnh tranh, thưởng hiệu quả kinh doanh cuối năm.",
      "Ngân sách đào tạo và chứng chỉ công nghệ 15 triệu/năm.",
      "Môi trường sản phẩm fintech hàng đầu Việt Nam."
    ]
  },
  {
    id: "job-04",
    title: "Fullstack Developer (Next.js + Python)",
    company: "Base.vn",
    companyLogo: "BS",
    category: "IT - Phần mềm",
    location: "Remote",
    workMode: "Remote",
    experience: "Middle",
    minYears: 2,
    salaryText: "24 - 35 triệu",
    salaryMin: 24,
    salaryMax: 35,
    postedDaysAgo: 3,
    deadline: "28/12/2026",
    skills: ["Next.js", "React", "Python", "FastAPI", "PostgreSQL", "Docker"],
    summary:
      "Xây dựng nền tảng SaaS quản trị doanh nghiệp và tích hợp các tính năng AI tự động hóa quy trình.",
    description: [
      "Phát triển end-to-end các tính năng mới trên Next.js và Python FastAPI.",
      "Tích hợp LLM / AI API để tự động tóm tắt công việc và gợi ý báo cáo.",
      "Làm việc 100% Remote với đội ngũ kỹ sư linh hoạt theo kết quả."
    ],
    requirements: [
      "Có kinh nghiệm thực tế với React/Next.js và Python (FastAPI hoặc Django).",
      "Chủ động cao trong môi trường làm việc từ xa.",
      "Đọc hiểu tài liệu kỹ thuật tiếng Anh tốt."
    ],
    benefits: [
      "Làm việc Remote hoàn toàn từ bất kỳ đâu.",
      "Hỗ trợ chi phí thiết bị góc làm việc tại nhà 10 triệu.",
      "Nghỉ phép linh hoạt và bảo hiểm toàn diện."
    ]
  },
  {
    id: "job-05",
    title: "AI Engineer / LLM Application Developer",
    company: "VinAI Labs",
    companyLogo: "VA",
    category: "Data & AI",
    location: "Hà Nội",
    workMode: "Hybrid",
    experience: "Middle",
    minYears: 2,
    salaryText: "30 - 50 triệu",
    salaryMin: 30,
    salaryMax: 50,
    postedDaysAgo: 1,
    deadline: "10/01/2027",
    skills: ["Python", "LLM", "RAG", "LangChain", "Vector DB", "FastAPI"],
    summary:
      "Nghiên cứu và triển khai hệ thống Chatbot AI, RAG và Agent phục vụ khách hàng doanh nghiệp.",
    description: [
      "Xây dựng pipeline RAG, tối ưu prompt và đánh giá chất lượng câu trả lời của LLM.",
      "Triển khai API inference và tích hợp cơ sở dữ liệu vector (Qdrant/Milvus/pgvector).",
      "Theo dõi chi phí token, độ trễ và độ chính xác trong môi trường production."
    ],
    requirements: [
      "Thành thạo Python, có kinh nghiệm xây dựng ứng dụng LLM/RAG thực tế.",
      "Hiểu biết về embeddings, chunking, reranking và evaluation metrics.",
      "Ưu tiên ứng viên có sản phẩm demo hoặc đóng góp mã nguồn mở."
    ],
    benefits: [
      "Mức lương top thị trường cùng gói cổ phiếu thưởng.",
      "Tiếp cận hạ tầng GPU mạnh mẽ và chuyên gia đầu ngành.",
      "Cơ hội tham gia hội thảo AI quốc tế."
    ]
  },
  {
    id: "job-06",
    title: "Data Analyst (SQL / Power BI / Python)",
    company: "Shopee Vietnam",
    companyLogo: "SP",
    category: "Data & AI",
    location: "TP. Hồ Chí Minh",
    workMode: "Onsite",
    experience: "Junior",
    minYears: 1,
    salaryText: "16 - 24 triệu",
    salaryMin: 16,
    salaryMax: 24,
    postedDaysAgo: 4,
    deadline: "29/12/2026",
    skills: ["SQL", "Python", "Power BI", "Excel", "Data Visualization"],
    summary:
      "Phân tích hành vi người mua, hiệu quả chiến dịch và xây dựng dashboard điều hành kinh doanh.",
    description: [
      "Viết truy vấn SQL trích xuất dữ liệu lớn từ data warehouse.",
      "Xây dựng báo cáo tự động trên Power BI / Looker Studio cho ban lãnh đạo.",
      "Đề xuất insight tăng tỷ lệ chuyển đổi và tối ưu chi phí marketing."
    ],
    requirements: [
      "Từ 1 năm kinh nghiệm Data Analyst hoặc Business Intelligence.",
      "Thành thạo SQL, Excel nâng cao và ít nhất 1 công cụ BI (Power BI/Tableau).",
      "Biết Python (Pandas) là lợi thế lớn."
    ],
    benefits: [
      "Review lương 2 lần/năm theo năng lực.",
      "Văn phòng hiện đại, khu pantry phong phú, phòng gym.",
      "Bảo hiểm sức khỏe và nhiều hoạt động gắn kết nội bộ."
    ]
  },
  {
    id: "job-07",
    title: "UI/UX Designer (Product Design)",
    company: "ZaloPay",
    companyLogo: "ZP",
    category: "Thiết kế - UI/UX",
    location: "TP. Hồ Chí Minh",
    workMode: "Hybrid",
    experience: "Middle",
    minYears: 2,
    salaryText: "20 - 30 triệu",
    salaryMin: 20,
    salaryMax: 30,
    postedDaysAgo: 2,
    deadline: "02/01/2027",
    skills: ["Figma", "UI/UX", "Design System", "Wireframe", "User Research"],
    summary:
      "Thiết kế trải nghiệm thanh toán mượt mà, trực quan cho hàng triệu người dùng di động.",
    description: [
      "Nghiên cứu hành vi người dùng, vẽ user flow, wireframe và prototype trên Figma.",
      "Phát triển và duy trì Design System đồng bộ giữa Web và Mobile App.",
      "Phối hợp chặt chẽ với PM và Frontend để kiểm tra chất lượng hiển thị sản phẩm."
    ],
    requirements: [
      "Từ 2 năm kinh nghiệm thiết kế sản phẩm số (App/Web).",
      "Thành thạo Figma, Auto Layout, Variants và Prototyping.",
      "Có Portfolio thể hiện rõ tư duy giải quyết vấn đề UX."
    ],
    benefits: [
      "Làm việc trong đội ngũ Product Design chuyên nghiệp.",
      "Thưởng Tết hấp dẫn, phụ cấp cơm trưa và gửi xe.",
      "Tài khoản Figma Pro và thư viện tài nguyên thiết kế."
    ]
  },
  {
    id: "job-08",
    title: "Digital Marketing Specialist (Performance)",
    company: "GHTK Tech & Logistics",
    companyLogo: "GH",
    category: "Marketing - Truyền thông",
    location: "Hà Nội",
    workMode: "Onsite",
    experience: "Junior",
    minYears: 1,
    salaryText: "14 - 22 triệu",
    salaryMin: 14,
    salaryMax: 22,
    postedDaysAgo: 3,
    deadline: "27/12/2026",
    skills: ["Facebook Ads", "Google Ads", "SEO", "Google Analytics", "Content Marketing"],
    summary:
      "Triển khai chiến dịch Performance Marketing thu hút khách hàng doanh nghiệp B2B và SME.",
    description: [
      "Lập kế hoạch và tối ưu ngân sách quảng cáo trên Google Ads, Facebook Ads, TikTok Ads.",
      "Theo dõi chỉ số CAC, ROAS, tỷ lệ chuyển đổi và A/B testing landing page.",
      "Phối hợp team Content sản xuất thông điệp thu hút đúng tệp khách hàng."
    ],
    requirements: [
      "Từ 1 năm kinh nghiệm trực tiếp chạy quảng cáo đa kênh.",
      "Đọc hiểu số liệu tốt trên GA4, Meta Business Suite.",
      "Tư duy tăng trưởng (Growth Mindset), chịu được KPI doanh số."
    ],
    benefits: [
      "Lương cứng cạnh tranh + thưởng theo hiệu quả chiến dịch.",
      "Ngân sách chạy thử nghiệm sáng tạo mỗi tháng.",
      "Cơ hội thăng tiến lên Performance Lead trong 1 năm."
    ]
  },
  {
    id: "job-09",
    title: "Content & Social Media Executive",
    company: "Coolmate",
    companyLogo: "CM",
    category: "Marketing - Truyền thông",
    location: "Hà Nội",
    workMode: "Hybrid",
    experience: "Intern / Fresher",
    minYears: 0,
    salaryText: "10 - 15 triệu",
    salaryMin: 10,
    salaryMax: 15,
    postedDaysAgo: 5,
    deadline: "24/12/2026",
    skills: ["Content Marketing", "Copywriting", "TikTok", "SEO", "Canva"],
    summary:
      "Sáng tạo nội dung truyền cảm hứng trên Fanpage, TikTok và Blog cho thương hiệu thời trang D2C.",
    description: [
      "Viết bài truyền thông, kịch bản video ngắn TikTok/Reels bắt trend.",
      "Quản lý lịch đăng bài và tương tác cộng đồng khách hàng trẻ.",
      "Đo lường lượt tiếp cận, tương tác và đề xuất format nội dung mới."
    ],
    requirements: [
      "Khả năng viết tiếng Việt mạch lạc, sáng tạo, nắm bắt xu hướng nhanh.",
      "Biết sử dụng Canva hoặc CapCut cơ bản là điểm cộng.",
      "Yêu thích lĩnh vực thương mại điện tử và thời trang."
    ],
    benefits: [
      "Môi trường startup trẻ trung, cởi mở, không gò bó trang phục.",
      "Giảm giá đặc biệt 40% khi mua sản phẩm công ty.",
      "Thưởng sáng tạo nội dung viral hàng tháng."
    ]
  },
  {
    id: "job-10",
    title: "Business Development / B2B Sales Executive",
    company: "MISA JSC",
    companyLogo: "MS",
    category: "Kinh doanh - Sales",
    location: "Hà Nội",
    workMode: "Onsite",
    experience: "Junior",
    minYears: 1,
    salaryText: "15 - 30 triệu",
    salaryMin: 15,
    salaryMax: 30,
    postedDaysAgo: 2,
    deadline: "31/12/2026",
    skills: ["B2B Sales", "Tư vấn khách hàng", "CRM", "Đàm phán", "SaaS"],
    summary:
      "Tư vấn giải pháp phần mềm quản trị doanh nghiệp và hóa đơn điện tử cho khách hàng SME.",
    description: [
      "Tìm kiếm, tiếp cận và demo giải pháp phần mềm cho chủ doanh nghiệp, kế toán trưởng.",
      "Theo dõi pipeline bán hàng trên CRM và chăm sóc khách hàng sau ký kết.",
      "Phối hợp đội ngũ triển khai để đảm bảo khách hàng sử dụng hiệu quả."
    ],
    requirements: [
      "Từ 1 năm kinh nghiệm kinh doanh B2B, phần mềm hoặc dịch vụ doanh nghiệp.",
      "Kỹ năng giao tiếp, thuyết trình và xử lý từ chối tự tin.",
      "Đam mê mục tiêu thu nhập không giới hạn theo hoa hồng."
    ],
    benefits: [
      "Lương cứng 10-14 triệu + hoa hồng 10-15% doanh số (thu nhập 20-35tr/tháng).",
      "Được đào tạo bài bản quy trình B2B SaaS Sales.",
      "Du lịch nghỉ dưỡng hàng năm và thưởng quý."
    ]
  },
  {
    id: "job-11",
    title: "IT Business Analyst (BA)",
    company: "Viettel Digital",
    companyLogo: "VD",
    category: "IT - Phần mềm",
    location: "Hà Nội",
    workMode: "Onsite",
    experience: "Middle",
    minYears: 2,
    salaryText: "22 - 34 triệu",
    salaryMin: 22,
    salaryMax: 34,
    postedDaysAgo: 3,
    deadline: "04/01/2027",
    skills: ["Business Analysis", "SRS", "SQL", "Figma", "Agile", "User Story"],
    summary:
      "Phân tích nghiệp vụ, viết tài liệu đặc tả cho các sản phẩm tài chính số quy mô lớn.",
    description: [
      "Làm việc với các bên liên quan để thu thập yêu cầu và phân tích bài toán nghiệp vụ.",
      "Viết User Story, SRS, vẽ BPMN, wireframe và nghiệm thu sản phẩm cùng QA/Dev.",
      "Đề xuất cải tiến luồng trải nghiệm dựa trên dữ liệu vận hành."
    ],
    requirements: [
      "Từ 2 năm kinh nghiệm làm IT Business Analyst cho sản phẩm web/app.",
      "Thành thạo viết tài liệu đặc tả, vẽ sơ đồ luồng và truy vấn SQL cơ bản.",
      "Giao tiếp rõ ràng, tư duy logic mạch lạc."
    ],
    benefits: [
      "Chế độ đãi ngộ cạnh tranh, thưởng ngày lễ lớn và cuối năm.",
      "Cơ hội tham gia dự án chuyển đổi số tầm quốc gia.",
      "Khám sức khỏe toàn diện và phụ cấp ăn ca."
    ]
  },
  {
    id: "job-12",
    title: "Senior Java / Spring Boot Developer",
    company: "Techcombank Digital",
    companyLogo: "TCB",
    category: "IT - Phần mềm",
    location: "Hà Nội",
    workMode: "Hybrid",
    experience: "Senior",
    minYears: 4,
    salaryText: "35 - 55 triệu",
    salaryMin: 35,
    salaryMax: 55,
    postedDaysAgo: 1,
    deadline: "15/01/2027",
    skills: ["Java", "Spring Boot", "Microservices", "Kafka", "Kubernetes", "AWS"],
    summary:
      "Kiến trúc và phát triển hệ thống ngân hàng số thế hệ mới với lưu lượng hàng triệu giao dịch/ngày.",
    description: [
      "Thiết kế kiến trúc microservices chịu tải cao bằng Java Spring Boot và Kafka.",
      "Mentor đội ngũ kỹ sư Junior/Middle, thiết lập chuẩn chất lượng code và CI/CD.",
      "Tối ưu độ sẵn sàng (High Availability) và bảo mật trên AWS EKS."
    ],
    requirements: [
      "Từ 4 năm kinh nghiệm Java Spring Boot và kiến trúc Microservices.",
      "Kinh nghiệm thực chiến với Kafka, Docker/Kubernetes và cloud (AWS/GCP).",
      "Ưu tiên ứng viên từng làm trong lĩnh vực Banking/Fintech."
    ],
    benefits: [
      "Gói thu nhập 14-16 tháng lương/năm + thưởng hiệu suất.",
      "Gói vay ưu đãi nhân viên và bảo hiểm sức khỏe VIP.",
      "Làm việc Hybrid linh hoạt."
    ]
  },
  {
    id: "job-13",
    title: "Chuyên viên Tuyển dụng IT (IT Recruiter)",
    company: "TopDev & Partners",
    companyLogo: "TD",
    category: "Tài chính - Nhân sự",
    location: "Đà Nẵng",
    workMode: "Hybrid",
    experience: "Junior",
    minYears: 1,
    salaryText: "12 - 19 triệu",
    salaryMin: 12,
    salaryMax: 19,
    postedDaysAgo: 4,
    deadline: "30/12/2026",
    skills: ["Tuyển dụng IT", "Sourcing", "Phỏng vấn", "Employer Branding", "LinkedIn"],
    summary:
      "Tìm kiếm và kết nối nhân sự công nghệ chất lượng cao cho các đội ngũ phát triển phần mềm.",
    description: [
      "Tiếp nhận yêu cầu tuyển dụng từ Hiring Manager, xây dựng chiến lược tìm ứng viên (LinkedIn, GitHub, cộng đồng Tech).",
      "Sàng lọc CV, phỏng vấn vòng văn hóa và đồng hành cùng ứng viên đến khi nhận việc.",
      "Tổ chức các hoạt động xây dựng thương hiệu tuyển dụng tại Đà Nẵng."
    ],
    requirements: [
      "Từ 1 năm kinh nghiệm tuyển dụng (ưu tiên tuyển dụng khối IT/Tech).",
      "Hiểu cơ bản các thuật ngữ công nghệ (Frontend, Backend, QA, DevOps).",
      "Khéo léo, tận tâm và có trách nhiệm cao."
    ],
    benefits: [
      "Lương cứng + thưởng nóng theo mỗi ứng viên onboard thành công.",
      "Văn phòng gần biển Đà Nẵng, môi trường thân thiện.",
      "Được tài trợ khóa học nâng cao chuyên môn HR."
    ]
  },
  {
    id: "job-14",
    title: "Remote QA / Automation Tester (Playwright)",
    company: "KMS Technology",
    companyLogo: "KMS",
    category: "IT - Phần mềm",
    location: "Remote",
    workMode: "Remote",
    experience: "Middle",
    minYears: 2,
    salaryText: "19 - 29 triệu",
    salaryMin: 19,
    salaryMax: 29,
    postedDaysAgo: 2,
    deadline: "03/01/2027",
    skills: ["QA/QC", "Playwright", "TypeScript", "API Testing", "Postman", "CI/CD"],
    summary:
      "Xây dựng bộ kiểm thử tự động E2E và API cho sản phẩm phần mềm thị trường Mỹ.",
    description: [
      "Thiết kế test plan, test case và tự động hóa kiểm thử web bằng Playwright + TypeScript.",
      "Kiểm thử API bằng Postman/Newman và tích hợp chạy tự động trên GitHub Actions.",
      "Phối hợp trực tiếp với khách hàng quốc tế theo mô hình Agile."
    ],
    requirements: [
      "Từ 2 năm kinh nghiệm QA/QC, trong đó ít nhất 1 năm viết Automation Test.",
      "Thành thạo Playwright hoặc Cypress/Selenium với JavaScript/TypeScript.",
      "Giao tiếp tiếng Anh đọc viết tốt."
    ],
    benefits: [
      "Làm việc 100% Remote, linh hoạt thời gian.",
      "Lớp học tiếng Anh miễn phí và trợ cấp chứng chỉ ISTQB.",
      "Thưởng dự án và bảo hiểm cho gia đình."
    ]
  },
  {
    id: "job-15",
    title: "Chuyên viên An ninh mạng (SOC Analyst / Pentester)",
    company: "Viettel Cyber Security",
    companyLogo: "VCS",
    category: "IT - Phần mềm",
    location: "Hà Nội",
    workMode: "Onsite",
    experience: "Junior",
    minYears: 1,
    salaryText: "18 - 32 triệu",
    salaryMin: 18,
    salaryMax: 32,
    postedDaysAgo: 1,
    deadline: "12/01/2027",
    skills: ["An ninh mạng", "Cybersecurity", "SOC", "SIEM", "Pentest", "OWASP", "Linux"],
    summary:
      "Giám sát an toàn thông tin 24/7, phân tích sự cố bảo mật và kiểm thử xâm nhập (Pentest) cho hệ thống doanh nghiệp lớn.",
    description: [
      "Theo dõi cảnh báo bảo mật trên hệ thống SIEM/EDR, điều tra và ứng cứu sự cố an ninh mạng.",
      "Thực hiện đánh giá lỗ hổng bảo mật Web/API/Network theo chuẩn OWASP Top 10.",
      "Đề xuất giải pháp gia cố hạ tầng (hardening) và viết báo cáo kỹ thuật định kỳ."
    ],
    requirements: [
      "Từ 1 năm kinh nghiệm về An ninh mạng, SOC hoặc Pentest.",
      "Nắm vững mạng máy tính (TCP/IP), Linux, phân tích log và các lỗ hổng phổ biến.",
      "Ưu tiên ứng viên có chứng chỉ CompTIA Security+, CEH hoặc eJPT."
    ],
    benefits: [
      "Thu nhập cạnh tranh kèm phụ cấp chứng chỉ bảo mật quốc tế.",
      "Được đào tạo thực chiến trên hệ thống phòng thủ mạng quy mô lớn.",
      "Bảo hiểm sức khỏe toàn diện và thưởng theo dự án."
    ]
  },
  {
    id: "job-16",
    title: "DevOps / Cloud Engineer (AWS & Kubernetes)",
    company: "VNG Cloud",
    companyLogo: "VNG",
    category: "IT - Phần mềm",
    location: "TP. Hồ Chí Minh",
    workMode: "Hybrid",
    experience: "Middle",
    minYears: 2,
    salaryText: "26 - 45 triệu",
    salaryMin: 26,
    salaryMax: 45,
    postedDaysAgo: 2,
    deadline: "10/01/2027",
    skills: ["DevOps", "AWS", "Kubernetes", "Docker", "Terraform", "CI/CD", "Linux"],
    summary:
      "Xây dựng và tự động hóa hạ tầng Cloud, tối ưu hệ thống CI/CD và độ ổn định dịch vụ quy mô hàng triệu người dùng.",
    description: [
      "Quản lý cụm Kubernetes (EKS), viết Infrastructure as Code bằng Terraform và Ansible.",
      "Thiết kế pipeline CI/CD trên GitLab CI / GitHub Actions và giám sát qua Prometheus/Grafana.",
      "Phối hợp đội ngũ phát triển tối ưu chi phí cloud và bảo mật hạ tầng."
    ],
    requirements: [
      "Từ 2 năm kinh nghiệm DevOps hoặc System/Cloud Engineer.",
      "Thành thạo Docker, Kubernetes, Linux và ít nhất 1 nền tảng Cloud (AWS/GCP).",
      "Kinh nghiệm xử lý sự cố production và tối ưu hiệu năng hệ thống."
    ],
    benefits: [
      "Thưởng tháng 13, thưởng hiệu suất và tài trợ thi chứng chỉ AWS/CKA.",
      "Làm việc Hybrid linh hoạt, trang bị thiết bị cấu hình cao.",
      "Môi trường kỹ thuật chuyên sâu, nhiều cơ hội phát triển."
    ]
  }
];
