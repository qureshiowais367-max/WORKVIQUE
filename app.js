
(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const state = {
    jobs: [],
    filtered: [],
    page: 1,
    pageSize: 9,
    country: "Worldwide",
    type: "all",
    category: "all",
    search: "",
    sort: "newest",
    cvText: ""
  };

  const AI_ENDPOINT = window.WORKVIQUE_CONFIG?.aiEndpoint || "";

  const safe = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  const cleanText = value => String(value ?? "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();

  const number = value =>
    value !== null && value !== undefined && value !== "" &&
    Number.isFinite(Number(value)) ? Number(value) : null;

  function salary(job) {
    const min = number(job.minSalary);
    const max = number(job.maxSalary);
    if (min === null && max === null) return "Salary not listed";

    const currency = job.currency || "USD";
    const period = job.salaryPeriod ? " / " + job.salaryPeriod : "";
    const format = n => new Intl.NumberFormat("en-US", {
      maximumFractionDigits: 0
    }).format(n);

    if (min !== null && max !== null) {
      return `${currency} ${format(min)}${min !== max ? "–" + format(max) : ""}${period}`;
    }
    return `${currency} ${format(min ?? max)}${period}`;
  }

  function locations(job) {
    const list = Array.isArray(job.locationRestrictions)
      ? job.locationRestrictions : [];
    return list.length ? list.join(", ") : "Worldwide";
  }

  function countryEligible(job, country) {
    if (country === "Worldwide") return true;

    const aliases = {
      "USA": "United States",
      "US": "United States",
      "UK": "United Kingdom",
      "UAE": "United Arab Emirates",
      "Türkiye": "Turkey"
    };

    const selected = (aliases[country] || country).toLowerCase();
    const restrictions = Array.isArray(job.locationRestrictions)
      ? job.locationRestrictions.map(x => String(x).toLowerCase().trim())
      : [];

    if (!restrictions.length) return true;

    const worldwide = [
      "worldwide", "anywhere", "remote worldwide", "global",
      "all countries", "everywhere"
    ];

    if (restrictions.some(x => worldwide.includes(x))) return true;

    const regionMap = {
      "United States": ["north america", "americas"],
      "Canada": ["north america", "americas"],
      "United Kingdom": ["europe", "emea"],
      "Germany": ["europe", "emea"],
      "France": ["europe", "emea"],
      "Netherlands": ["europe", "emea"],
      "Spain": ["europe", "emea"],
      "Italy": ["europe", "emea"],
      "Portugal": ["europe", "emea"],
      "Ireland": ["europe", "emea"],
      "Sweden": ["europe", "emea"],
      "Norway": ["europe", "emea"],
      "Denmark": ["europe", "emea"],
      "Switzerland": ["europe", "emea"],
      "Poland": ["europe", "emea"],
      "Pakistan": ["asia", "apac"],
      "India": ["asia", "apac"],
      "Bangladesh": ["asia", "apac"],
      "Philippines": ["asia", "apac"],
      "Singapore": ["asia", "apac"],
      "Malaysia": ["asia", "apac"],
      "Indonesia": ["asia", "apac"],
      "Australia": ["apac", "asia pacific"],
      "New Zealand": ["apac", "asia pacific"],
      "Japan": ["asia", "apac"],
      "South Korea": ["asia", "apac"],
      "United Arab Emirates": ["middle east", "emea"],
      "Saudi Arabia": ["middle east", "emea"],
      "South Africa": ["africa", "emea"],
      "Nigeria": ["africa", "emea"],
      "Kenya": ["africa", "emea"],
      "Brazil": ["latin america", "south america", "americas"],
      "Mexico": ["latin america", "north america", "americas"],
      "Argentina": ["latin america", "south america", "americas"]
    };

    const terms = [selected, ...(regionMap[country] || [])];

    return restrictions.some(item =>
      terms.some(term => item === term || item.includes(term))
    );
  }

  function typeOf(job) {
    return String(job.employmentType || "Other")
      .toLowerCase().replace(/[-_]/g, " ");
  }

  function categoryMatches(job) {
    const seniority = (
      Array.isArray(job.seniority)
        ? job.seniority.join(" ")
        : String(job.seniority || "")
    ).toLowerCase();

    const type = typeOf(job);
    const title = String(job.title || "").toLowerCase();
    const combined = seniority + " " + title;

    if (state.category === "entry")
      return /entry|junior|graduate|intern|associate|trainee/.test(combined);

    if (state.category === "experienced")
      return /senior|lead|manager|director|mid.level|principal|experienced/.test(combined);

    if (state.category === "internship")
      return /intern/.test(type + " " + seniority + " " + title);

    if (state.category === "freelance")
      return /freelance|contract/.test(type);

    return true;
  }

  function typeMatches(job) {
    return state.type === "all" || typeOf(job).includes(state.type);
  }

  function isExpired(job) {
    const expiry = Number(job.expiryDate);
    return Number.isFinite(expiry) && expiry > 0 && expiry * 1000 < Date.now();
  }

  function dateLabel(job) {
    const stamp = Number(job.pubDate);
    if (!stamp) return "Recently listed";
    const date = new Date(stamp * 1000);
    return Number.isNaN(date.getTime())
      ? "Recently listed"
      : date.toLocaleDateString(undefined, {
          month: "short", day: "numeric", year: "numeric"
        });
  }

  function matchesSearch(job) {
    if (!state.search) return true;
    const content = [
      job.title, job.companyName, job.excerpt, job.description,
      job.parentCategories, job.categories, job.employmentType, job.seniority
    ].flat().join(" ").toLowerCase();
    return content.includes(state.search);
  }

  function sortJobs(list) {
    if (state.sort === "salary") {
      return list.sort((a, b) =>
        (number(b.maxSalary) ?? number(b.minSalary) ?? 0) -
        (number(a.maxSalary) ?? number(a.minSalary) ?? 0)
      );
    }
    if (state.sort === "company") {
      return list.sort((a, b) =>
        String(a.companyName || "").localeCompare(String(b.companyName || ""))
      );
    }
    return list.sort((a, b) =>
      (Number(b.pubDate) || 0) - (Number(a.pubDate) || 0)
    );
  }

  function applyFilters() {
    state.filtered = sortJobs(state.jobs.filter(job =>
      !isExpired(job) &&
      countryEligible(job, state.country) &&
      typeMatches(job) &&
      categoryMatches(job) &&
      matchesSearch(job)
    ));
    state.page = 1;
    render();
  }

  function jobCard(job, index) {
    const company = job.companyName || "Company";
    const logo = job.companyLogo && /^https?:\/\//i.test(job.companyLogo)
      ? `<img src="${safe(job.companyLogo)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
      : safe(company.slice(0, 1).toUpperCase());

    const tags = [
      job.employmentType,
      ...(Array.isArray(job.seniority) ? job.seniority.slice(0, 1) : [])
    ].filter(Boolean);

    const location = locations(job);

    return `
      <article class="job-card">
        <div class="card-top">
          <div class="company-logo">${logo}</div>
          <span class="date">${safe(dateLabel(job))}</span>
        </div>
        <h3>${safe(job.title || "Remote opportunity")}</h3>
        <p class="company">${safe(company)}</p>
        <div class="job-tags">
          ${tags.map(tag => `<span>${safe(tag)}</span>`).join("")}
          <span>${safe(location.length > 42 ? location.slice(0, 39) + "…" : location)}</span>
        </div>
        <div class="card-bottom">
          <span class="salary">${safe(salary(job))}</span>
          <button class="details-btn" data-job-index="${index}">View details ↗</button>
        </div>
      </article>
    `;
  }

  function render() {
    const grid = $("#jobGrid");
    const count = $("#jobsCount");
    const empty = $("#emptyState");
    const status = $("#jobsStatus");
    if (!grid || !count || !empty || !status) return;

    count.textContent = state.filtered.length.toLocaleString();

    const pages = Math.max(1, Math.ceil(state.filtered.length / state.pageSize));
    if (state.page > pages) state.page = pages;

    const from = (state.page - 1) * state.pageSize;
    const pageJobs = state.filtered.slice(from, from + state.pageSize);

    grid.innerHTML = pageJobs.map((job, index) =>
      jobCard(job, from + index)
    ).join("");

    empty.hidden = state.filtered.length !== 0;
    grid.hidden = state.filtered.length === 0;

    status.textContent = state.jobs.length
      ? `Showing ${state.filtered.length.toLocaleString()} matching roles from ${state.jobs.length.toLocaleString()} listings.`
      : "No job listings are available right now.";

    renderPagination(pages);
    renderInsights();
  }

  function renderPagination(pages) {
    const element = $("#pagination");
    if (!element) return;

    if (state.filtered.length <= state.pageSize) {
      element.innerHTML = "";
      return;
    }

    element.innerHTML = `
      <button ${state.page === 1 ? "disabled" : ""} data-page="${state.page - 1}">← Previous</button>
      <span>Page ${state.page} of ${pages}</span>
      <button ${state.page === pages ? "disabled" : ""} data-page="${state.page + 1}">Next →</button>
    `;
  }

  function openJob(index) {
    const job = state.filtered[index];
    if (!job) return;

    const content = $("#modalContent");
    const restrictions = Array.isArray(job.locationRestrictions) &&
      job.locationRestrictions.length
      ? job.locationRestrictions.join(", ")
      : "No country restriction listed";

    const seniority = Array.isArray(job.seniority)
      ? job.seniority.join(", ")
      : (job.seniority || "Not specified");

    const description = cleanText(
      job.description || job.excerpt || "No full description supplied."
    );

    const link = job.applicationLink && /^https?:\/\//i.test(job.applicationLink)
      ? job.applicationLink : "";

    content.innerHTML = `
      <div class="modal-eyebrow">WORKVIQUE OPPORTUNITY</div>
      <h2 id="modalTitle">${safe(job.title || "Remote opportunity")}</h2>
      <div class="modal-company">${safe(job.companyName || "Company")} · ${safe(dateLabel(job))}</div>
      <div class="detail-pills">
        <span>${safe(job.employmentType || "Type not listed")}</span>
        <span>${safe(seniority)}</span>
      </div>
      <div class="detail-salary">${safe(salary(job))}</div>
      <div class="detail-block">
        <h3>Eligible locations</h3>
        <p>${safe(restrictions)}</p>
      </div>
      <div class="detail-block">
        <h3>About this role</h3>
        <div class="job-description">${safe(description)}</div>
      </div>
      ${link
        ? `<a class="button apply-now" href="${safe(link)}" target="_blank" rel="noopener noreferrer">Apply on employer website ↗</a>`
        : `<p class="no-link">An application link was not provided for this listing.</p>`
      }
      <p class="modal-note">Confirm the latest details and eligibility on the employer’s website before applying.</p>
    `;

    $("#jobModal").classList.add("open");
    $("#jobModal").setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
  }

  function closeModal() {
    $("#jobModal").classList.remove("open");
    $("#jobModal").setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
  }

  function resetFilters() {
    Object.assign(state, {
      country: "Worldwide", type: "all", category: "all",
      search: "", sort: "newest"
    });

    $("#countrySelect").value = "Worldwide";
    $("#typeSelect").value = "all";
    $("#sortSelect").value = "newest";
    $("#searchInput").value = "";

    $$(".chip").forEach(button =>
      button.classList.toggle("active", button.dataset.filter === "all")
    );
    applyFilters();
  }

  // CV reading and matching

  const skillDictionary = [
    "javascript", "typescript", "python", "java", "c++", "c#", "php",
    "ruby", "go", "rust", "html", "css", "react", "angular", "vue",
    "node.js", "next.js", "sql", "mysql", "postgresql", "mongodb",
    "firebase", "aws", "azure", "google cloud", "docker", "kubernetes",
    "git", "github", "linux", "api", "rest api", "graphql",
    "machine learning", "artificial intelligence", "data analysis",
    "data science", "excel", "power bi", "tableau", "statistics",
    "figma", "adobe photoshop", "illustrator", "ui design", "ux design",
    "graphic design", "product design", "project management",
    "agile", "scrum", "communication", "leadership", "teamwork",
    "marketing", "digital marketing", "seo", "social media",
    "content writing", "copywriting", "sales", "customer service",
    "customer support", "business development", "accounting",
    "financial analysis", "bookkeeping", "human resources", "recruitment",
    "video editing", "premiere pro", "after effects", "capcut",
    "wordpress", "shopify", "e-commerce", "research", "teaching",
    "presentation", "problem solving", "time management",
    "project coordination", "quality assurance", "testing",
    "cybersecurity", "networking", "devops", "cloud computing"
  ];

  function findSkills(text) {
    const normalized = String(text || "").toLowerCase();
    return skillDictionary.filter(skill => {
      const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp("(^|[^a-z0-9])" + escaped + "([^a-z0-9]|$)", "i").test(normalized);
    });
  }

  async function extractCV(file) {
    const ext = file.name.split(".").pop().toLowerCase();

    if (ext === "txt") return await file.text();

    if (ext === "pdf") {
      if (!window.pdfjsLib) throw new Error("PDF reader could not load. Check your internet connection and try again.");

      pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

      const buffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
      let text = "";

      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        text += content.items.map(item => item.str).join(" ") + "\n";
      }
      return text;
    }

    if (ext === "docx") {
      if (!window.mammoth) throw new Error("DOCX reader could not load. Check your internet connection and try again.");
      const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
      return result.value;
    }

    throw new Error("Please select a PDF, DOCX or TXT file.");
  }

  function matchCV(text) {
    const cvSkills = findSkills(text);
    const cvWords = new Set(
      String(text).toLowerCase().match(/[a-z][a-z0-9+#.-]{2,}/g) || []
    );

    const scored = state.jobs
      .filter(job => !isExpired(job) && countryEligible(job, state.country))
      .map(job => {
        const description = cleanText([
          job.title, job.description, job.excerpt,
          job.categories, job.parentCategories, job.seniority
        ].flat().join(" "));

        const jobSkills = findSkills(description);
        const matched = jobSkills.filter(skill => cvSkills.includes(skill));
        const missing = jobSkills.filter(skill => !cvSkills.includes(skill));

        const titleWords = String(job.title || "").toLowerCase()
          .match(/[a-z][a-z0-9+#.-]{2,}/g) || [];

        const titleMatches = titleWords.filter(word => cvWords.has(word)).length;
        const skillScore = jobSkills.length
          ? Math.round((matched.length / jobSkills.length) * 85)
          : 0;
        const titleScore = titleWords.length
          ? Math.round((titleMatches / titleWords.length) * 15)
          : 0;

        return {
          job,
          score: Math.min(99, skillScore + titleScore),
          matched,
          missing
        };
      })
      .filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);

    return { cvSkills, scored };
  }

  function renderCVResults(result) {
    const target = $("#cvResults");
    const skillLine = result.cvSkills.length
      ? result.cvSkills.map(safe).join(", ")
      : "No recognised skills found in the uploaded text.";

    target.innerHTML = `
      <div class="match-result">
        <h4>Skills detected in your CV</h4>
        <p>${skillLine}</p>
      </div>
      <h3>Jobs matching your CV</h3>
      ${result.scored.length ? result.scored.map(item => `
        <article class="match-result">
          <div class="match-score">${item.score}%</div>
          <div class="match-meter"><span style="width:${item.score}%"></span></div>
          <h4>${safe(item.job.title || "Remote role")}</h4>
          <p>${safe(item.job.companyName || "Company")} · ${safe(locations(item.job))}</p>
          <p><b>Matched skills:</b> ${item.matched.length ? item.matched.map(safe).join(", ") : "Title keywords"}</p>
          ${item.missing.length ? `<p><b>Other listed skills:</b> ${item.missing.slice(0, 6).map(safe).join(", ")}</p>` : ""}
          <a href="${safe(item.job.applicationLink || "#")}" target="_blank" rel="noopener noreferrer">View original opportunity ↗</a>
        </article>
      `).join("") : `
        <div class="results-empty">
          <h3>No clear matches found</h3>
          <p>Try a CV with more searchable text or select Worldwide to compare against more listings.</p>
        </div>
      `}
      <p class="source-disclaimer">Match scores are approximate keyword comparisons, not a hiring decision or guarantee. Some job descriptions may not list skills explicitly.</p>
    `;
  }

  async function handleCV(file) {
    const result = $("#fileResult");
    const target = $("#cvResults");

    if (!file) return;

    if (!/\.(pdf|docx|txt)$/i.test(file.name)) {
      result.textContent = "Please choose a PDF, DOCX or TXT file.";
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      result.textContent = "File is larger than 8 MB. Please choose a smaller CV.";
      return;
    }

    result.textContent = "Reading your CV on this device…";
    target.innerHTML = `<div class="loading">Extracting text and comparing job skills…</div>`;

    try {
      const text = await extractCV(file);
      if (!text.trim()) throw new Error("No readable text was found. Scanned image-only PDFs may not work.");

      state.cvText = text;
      const matches = matchCV(text);
      renderCVResults(matches);
      result.textContent = `${file.name} · ${(file.size / 1024).toFixed(1)} KB · Processed on this device`;
    } catch (error) {
      console.error("CV processing error:", error);
      result.textContent = error.message || "Could not read this file.";
      target.innerHTML = `<div class="results-empty"><h3>CV could not be processed</h3><p>${safe(error.message)}</p></div>`;
    }
  }

  // Data-based insights

  function renderInsights() {
    const target = $("#insightsGrid");
    if (!target || !state.jobs.length) return;

    const active = state.jobs.filter(job => !isExpired(job));
    const salaryJobs = active.filter(job =>
      number(job.minSalary) !== null || number(job.maxSalary) !== null
    );

    const salaryValues = salaryJobs.map(job =>
      number(job.maxSalary) ?? number(job.minSalary)
    ).filter(value => value !== null && value > 0);

    const average = salaryValues.length
      ? Math.round(salaryValues.reduce((a, b) => a + b, 0) / salaryValues.length)
      : null;

    const skills = {};
    active.forEach(job => {
      findSkills(cleanText([
        job.title, job.description, job.excerpt, job.categories
      ].flat().join(" "))).forEach(skill => {
        skills[skill] = (skills[skill] || 0) + 1;
      });
    });

    const topSkills = Object.entries(skills)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const categories = {};
    active.forEach(job => {
      (Array.isArray(job.parentCategories) ? job.parentCategories : [])
        .forEach(category => {
          categories[category] = (categories[category] || 0) + 1;
        });
    });

    const topCategories = Object.entries(categories)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    target.innerHTML = `
      <article class="insight-card">
        <span>01</span>
        <h3>Active listings</h3>
        <p>${active.length.toLocaleString()} listings in the current feed have not passed their listed expiry date.</p>
      </article>
      <article class="insight-card">
        <span>02</span>
        <h3>Salary snapshot</h3>
        <p>${average ? `Average listed maximum/minimum salary figure: USD or mixed currencies ${average.toLocaleString()}.` : "Not enough salary information is available."} Based on ${salaryValues.length} listings with salary data; currencies may differ.</p>
      </article>
      <article class="insight-card">
        <span>03</span>
        <h3>Skills appearing in jobs</h3>
        <p>${topSkills.length ? topSkills.map(([skill, count]) => `${safe(skill)} (${count})`).join(" · ") : "Not enough skill data available."}</p>
      </article>
      <article class="insight-card">
        <span>04</span>
        <h3>Hiring categories</h3>
        <p>${topCategories.length ? topCategories.map(([name, count]) => `${safe(name)} (${count})`).join(" · ") : "Category information is not available."}</p>
      </article>
    `;
  }

  // AI assistant: requires a separately hosted secure backend.

  function addChatMessage(message, type) {
    const box = $("#chatMessages");
    const item = document.createElement("div");
    item.className = type === "user" ? "user-message" : "assistant-message";
    item.textContent = message;
    box.appendChild(item);
    box.scrollTop = box.scrollHeight;
  }

  async function sendChatMessage(message) {
    if (!AI_ENDPOINT) {
      addChatMessage(
        "The AI service is not connected yet. Workvique needs a secure backend to provide genuine AI answers. No simulated answer will be shown.",
        "assistant"
      );
      return;
    }

    try {
      const response = await fetch(AI_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          cvText: state.cvText.slice(0, 12000),
          country: state.country
        })
      });

      if (!response.ok) throw new Error("AI service returned an error.");

      const data = await response.json();
      const answer = data.reply || data.answer || data.message;

      if (!answer || typeof answer !== "string") {
        throw new Error("The AI service did not return a readable answer.");
      }

      addChatMessage(answer, "assistant");
    } catch (error) {
      console.error("AI connection error:", error);
      addChatMessage(
        "I couldn't connect to the AI service. Please try again later.",
        "assistant"
      );
    }
  }

  function setupAI() {
    const status = $("#aiStatus");
    const availability = $("#assistantAvailability");

    if (AI_ENDPOINT) {
      status.textContent = "AI endpoint configured. Service availability is checked when you send a message.";
      availability.textContent = "AI service configured";
    } else {
      status.textContent = "AI connection is not configured yet. A secure backend is required.";
      availability.textContent = "Not connected";
    }

    $("#chatForm").addEventListener("submit", async event => {
      event.preventDefault();
      const input = $("#chatInput");
      const message = input.value.trim();
      if (!message) return;

      addChatMessage(message, "user");
      input.value = "";
      await sendChatMessage(message);
    });
  }

  // News remains explicitly unavailable until a real feed is connected.

  function setupNewsStatus() {
    const target = $("#newsGrid");
    if (!target) return;

    target.innerHTML = `
      <div class="news-loading">
        <h3>Career news feed is not connected yet.</h3>
        <p>Real publisher feeds and article links will appear here once the news service is configured. We will not display invented headlines.</p>
      </div>
    `;
  }

  async function loadJobs() {
    const status = $("#jobsStatus");
    const grid = $("#jobGrid");

    try {
      const response = await fetch("./jobs.json?refresh=" + Date.now(), {
        cache: "no-store"
      });

      if (!response.ok) {
        throw new Error("Could not load jobs.json (" + response.status + ").");
      }

      const data = await response.json();
      state.jobs = Array.isArray(data)
        ? data
        : (Array.isArray(data.jobs) ? data.jobs : []);

      if (!state.jobs.length) throw new Error("The jobs feed is currently empty.");

      applyFilters();

      const fetched = data.fetchedAt
        ? new Date(data.fetchedAt).toLocaleString()
        : "";

      status.textContent = `Job feed loaded successfully · ${state.jobs.length.toLocaleString()} source listings${fetched ? " · Last feed update: " + fetched : ""}.`;
    } catch (error) {
      console.error("Workvique jobs error:", error);
      status.textContent = "We couldn't load the job feed. Please try again.";
      grid.innerHTML = `
        <div class="loading error">
          <h3>Jobs are temporarily unavailable</h3>
          <p>${safe(error.message)}</p>
          <button class="button button-outline" id="retryJobs">Try again</button>
        </div>
      `;
      grid.hidden = false;
      $("#emptyState").hidden = true;
      $("#jobsCount").textContent = "0";
      $("#retryJobs")?.addEventListener("click", loadJobs);
    }
  }

  function setupEvents() {
    $("#searchInput").addEventListener("input", event => {
      state.search = event.target.value.trim().toLowerCase();
      applyFilters();
    });

    $("#countrySelect").addEventListener("change", event => {
      state.country = event.target.value;
      applyFilters();
      if (state.cvText) renderCVResults(matchCV(state.cvText));
    });

    $("#typeSelect").addEventListener("change", event => {
      state.type = event.target.value;
      applyFilters();
    });

    $("#sortSelect").addEventListener("change", event => {
      state.sort = event.target.value;
      applyFilters();
    });

    $("#quickFilters").addEventListener("click", event => {
      const button = event.target.closest("[data-filter]");
      if (!button) return;

      state.category = button.dataset.filter;
      $$(".chip").forEach(item =>
        item.classList.toggle("active", item === button)
      );
      applyFilters();
    });

    $("#resetFilters").addEventListener("click", resetFilters);
    $("#emptyReset").addEventListener("click", resetFilters);

    $("#jobGrid").addEventListener("click", event => {
      const button = event.target.closest("[data-job-index]");
      if (button) openJob(Number(button.dataset.jobIndex));
    });

    $("#pagination").addEventListener("click", event => {
      const button = event.target.closest("[data-page]");
      if (!button || button.disabled) return;
      state.page = Number(button.dataset.page);
      render();
      $("#jobs").scrollIntoView({ behavior: "smooth" });
    });

    $("#modalClose").addEventListener("click", closeModal);
    $("#jobModal").addEventListener("click", event => {
      if (event.target.matches("[data-close-modal]")) closeModal();
    });

    document.addEventListener("keydown", event => {
      if (event.key === "Escape") closeModal();
    });

    $("#menuToggle").addEventListener("click", () => {
      const nav = $("#mainNav");
      const open = nav.classList.toggle("open");
      $("#menuToggle").setAttribute("aria-expanded", String(open));
    });

    $$("#mainNav a").forEach(link => {
      link.addEventListener("click", () => {
        $("#mainNav").classList.remove("open");
        $("#menuToggle").setAttribute("aria-expanded", "false");
      });
    });

    $("#cvFile").addEventListener("change", event => {
      handleCV(event.target.files?.[0]);
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    $("#year").textContent = new Date().getFullYear();
    setupEvents();
    setupAI();
    setupNewsStatus();
    loadJobs();
  });
})();
