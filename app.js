
(() => {
"use strict";

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];

const state = {
  jobs: [],
  filtered: [],
  page: 1,
  pageSize: 9,
  country: "Worldwide",
  type: "all",
  category: "all",
  search: "",
  sort: "newest"
};

const safe = value =>
  String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

const cleanText = value =>
  String(value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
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
  const format = n =>
    new Intl.NumberFormat("en-US", {
      maximumFractionDigits: 0
    }).format(n);

  if (min !== null && max !== null) {
    return `${currency} ${format(min)}${min !== max ? "–" + format(max) : ""}${period}`;
  }

  return `${currency} ${format(min ?? max)}${period}`;
}

function locations(job) {
  const list = Array.isArray(job.locationRestrictions)
    ? job.locationRestrictions
    : [];

  return list.length ? list.join(", ") : "Worldwide";
}

function countryEligible(job, country) {
  if (country === "Worldwide") return true;

  const restrictions = Array.isArray(job.locationRestrictions)
    ? job.locationRestrictions
    : [];

  if (!restrictions.length) return true;

  const aliases = {
    "USA": "United States",
    "US": "United States",
    "UK": "United Kingdom",
    "UAE": "United Arab Emirates"
  };

  const selected = (aliases[country] || country).toLowerCase();

  return restrictions.some(item => {
    const value = String(item).trim().toLowerCase();
    return value === selected ||
      value === "worldwide" ||
      value === "anywhere" ||
      value === "remote worldwide";
  });
}

function typeOf(job) {
  return String(job.employmentType || "Other")
    .toLowerCase()
    .replace(/[-_]/g, " ");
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

  if (state.category === "entry") {
    return /entry|junior|graduate|intern|associate|trainee/.test(combined);
  }

  if (state.category === "experienced") {
    return /senior|lead|manager|director|mid.level|principal|experienced/.test(combined);
  }

  if (state.category === "internship") {
    return /intern/.test(type + " " + seniority + " " + title);
  }

  if (state.category === "freelance") {
    return /freelance|contract/.test(type);
  }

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
        month: "short",
        day: "numeric",
        year: "numeric"
      });
}

function matchesSearch(job) {
  if (!state.search) return true;

  const content = [
    job.title,
    job.companyName,
    job.excerpt,
    job.description,
    job.parentCategories,
    job.categories,
    job.employmentType,
    job.seniority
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
  state.filtered = sortJobs(
    state.jobs.filter(job =>
      !isExpired(job) &&
      countryEligible(job, state.country) &&
      typeMatches(job) &&
      categoryMatches(job) &&
      matchesSearch(job)
    )
  );

  state.page = 1;
  render();
}

function jobCard(job, index) {
  const company = job.companyName || "Company";
  const initial = safe(company.slice(0, 1).toUpperCase());

  const logo = job.companyLogo &&
    /^https?:\/\//i.test(job.companyLogo)
      ? `<img src="${safe(job.companyLogo)}" alt="" loading="lazy">`
      : initial;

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
        <button class="details-btn" data-job-index="${index}">
          View details ↗
        </button>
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
}

function renderPagination(pages) {
  const element = $("#pagination");
  if (!element) return;

  if (state.filtered.length <= state.pageSize) {
    element.innerHTML = "";
    return;
  }

  element.innerHTML = `
    <button ${state.page === 1 ? "disabled" : ""} data-page="${state.page - 1}">
      ← Previous
    </button>
    <span>Page ${state.page} of ${pages}</span>
    <button ${state.page === pages ? "disabled" : ""} data-page="${state.page + 1}">
      Next →
    </button>
  `;
}

function openJob(index) {
  const job = state.filtered[index];
  if (!job) return;

  const content = $("#modalContent");

  const restrictions =
    Array.isArray(job.locationRestrictions) && job.locationRestrictions.length
      ? job.locationRestrictions.join(", ")
      : "No country restriction listed";

  const seniority = Array.isArray(job.seniority)
    ? job.seniority.join(", ")
    : (job.seniority || "Not specified");

  const description = cleanText(
    job.description || job.excerpt || "No full description supplied."
  );

  const link = job.applicationLink &&
    /^https?:\/\//i.test(job.applicationLink)
      ? job.applicationLink
      : "";

  content.innerHTML = `
    <div class="modal-eyebrow">WORKVIQUE OPPORTUNITY</div>

    <h2 id="modalTitle">${safe(job.title || "Remote opportunity")}</h2>

    <div class="modal-company">
      ${safe(job.companyName || "Company")} · ${safe(dateLabel(job))}
    </div>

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

    ${
      link
        ? `<a class="btn primary apply-now" href="${safe(link)}" target="_blank" rel="noopener noreferrer">Apply on employer website ↗</a>`
        : `<p class="no-link">An application link was not provided for this listing.</p>`
    }

    <p class="modal-note">
      Please confirm the latest details and your eligibility on the employer’s website before applying.
    </p>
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
  state.country = "Worldwide";
  state.type = "all";
  state.category = "all";
  state.search = "";
  state.sort = "newest";

  $("#countrySelect").value = "Worldwide";
  $("#typeSelect").value = "all";
  $("#sortSelect").value = "newest";
  $("#searchInput").value = "";

  $$(".chip").forEach(button =>
    button.classList.toggle("active", button.dataset.filter === "all")
  );

  applyFilters();
}

function setupEvents() {
  $("#searchInput").addEventListener("input", event => {
    state.search = event.target.value.trim().toLowerCase();
    applyFilters();
  });

  $("#countrySelect").addEventListener("change", event => {
    state.country = event.target.value;
    applyFilters();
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
    const file = event.target.files?.[0];
    if (!file) return;

    const allowed = /\.(pdf|doc|docx|txt)$/i.test(file.name);

    $("#fileResult").textContent = allowed
      ? `${file.name} · ${(file.size / 1024).toFixed(1)} KB · Selected on this device only`
      : "Please choose a PDF, DOC, DOCX or TXT file.";

    $("#cvTips").innerHTML = allowed
      ? [
          "Keep your CV to 1–2 pages where possible.",
          "Put your most relevant experience near the top.",
          "Match skills and keywords to each job description.",
          "Include a professional email and portfolio link."
        ].map(item => `<li>${safe(item)}</li>`).join("")
      : "<li>Select a supported CV file to continue.</li>";
  });

  const responses = {
    start: "Start with entry-level, trainee and junior roles. Build a one-page CV around practical projects, transferable skills and measurable results. Use the Entry level filter above to explore suitable listings.",

    change: "Choose 2–3 target job titles, identify the skills they share, then update your CV with examples that prove those skills. Search by the target role and review the requirements before applying.",

    freelance: "Prepare a small portfolio with 2–3 examples, define one clear service and set a realistic rate. Use the Freelance filter above and check each listing’s contract terms."
  };

  $$(".interest-options button").forEach(button => {
    button.addEventListener("click", () => {
      $$(".interest-options button").forEach(item =>
        item.classList.toggle("selected", item === button)
      );

      $("#guideResponse").textContent =
        responses[button.dataset.interest] || "Choose a career option to get started.";
    });
  });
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

    if (!state.jobs.length) {
      throw new Error("The jobs feed is currently empty.");
    }

    applyFilters();

  } catch (error) {
    console.error("Workvique jobs error:", error);

    status.textContent =
      "We couldn’t load the job feed. Please refresh the page in a moment.";

    grid.innerHTML = `
      <div class="loading error">
        <h3>Jobs are temporarily unavailable</h3>
        <p>The automatic job feed may be updating. Please try again shortly.</p>
        <button class="btn secondary" id="retryJobs">Try again</button>
      </div>
    `;

    grid.hidden = false;
    $("#emptyState").hidden = true;
    $("#jobsCount").textContent = "0";

    $("#retryJobs")?.addEventListener("click", loadJobs);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  $("#year").textContent = new Date().getFullYear();

  setupEvents();
  loadJobs();
});

})();
