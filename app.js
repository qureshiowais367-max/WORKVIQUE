"use strict";

const JOBS_URL = "jobs.json";
const PAGE_SIZE = 8;

const state = {
  jobs: [],
  filtered: [],
  page: 1,
  category: "all"
};

const $ = (id) => document.getElementById(id);

const searchInput = $("searchInput");
const countrySelect = $("countrySelect");
const typeSelect = $("typeSelect");
const sortSelect = $("sortSelect");
const jobList = $("jobList");
const emptyState = $("emptyState");
const pagination = $("pagination");

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function cleanText(value) {
  return String(value ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function companyInitials(name) {
  const words = String(name || "Company").trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map(word => word[0]).join("").toUpperCase();
}

function logoHTML(job, large = false) {
  const name = escapeHTML(job.companyName || "Company");
  const logo = String(job.companyLogo || "").trim();

  if (logo && /^https:\/\/[^ ]+$/i.test(logo)) {
    return `<div class="company-logo${large ? " large-logo" : ""}">
      <img src="${escapeHTML(logo)}" alt="${name} logo" loading="lazy"
        onerror="this.parentElement.textContent='${escapeHTML(companyInitials(job.companyName))}'">
    </div>`;
  }

  return `<div class="company-logo${large ? " large-logo" : ""}" aria-label="${name}">
    ${escapeHTML(companyInitials(job.companyName))}
  </div>`;
}

function formatSalary(job) {
  const min = Number(job.minSalary);
  const max = Number(job.maxSalary);
  const currency = String(job.currency || "USD").toUpperCase();
  const period = String(job.salaryPeriod || "year").toLowerCase();

  if ((!Number.isFinite(min) || min <= 0) && (!Number.isFinite(max) || max <= 0)) {
    return "Salary not specified";
  }

  const formatter = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0
  });

  let amount = "";
  if (min > 0 && max > 0) {
    amount = `${formatter.format(min)} – ${formatter.format(max)}`;
  } else {
    amount = formatter.format(min > 0 ? min : max);
  }

  let periodText = "";
  if (period.includes("annual") || period.includes("year")) periodText = "/ year";
  else if (period.includes("month")) periodText = "/ month";
  else if (period.includes("hour")) periodText = "/ hour";
  else if (period.includes("week")) periodText = "/ week";

  return `${currency} ${amount}${periodText}`;
}

function formatDate(timestamp) {
  const number = Number(timestamp);
  if (!Number.isFinite(number) || number <= 0) return "Recently listed";

  const date = new Date(number * 1000);
  if (Number.isNaN(date.getTime())) return "Recently listed";

  return date.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function getLocations(job) {
  const locations = Array.isArray(job.locationRestrictions)
    ? job.locationRestrictions.filter(Boolean)
    : [];

  return locations.length ? locations.join(", ") : "Worldwide / location flexible";
}

function getSeniority(job) {
  if (Array.isArray(job.seniority)) return job.seniority.join(", ");
  return String(job.seniority || "Not specified");
}

function getExcerpt(job) {
  const text = cleanText(job.excerpt || job.description || "");
  if (!text) return "Open the job details to learn more about this opportunity.";
  return text.length > 165 ? text.slice(0, 162) + "..." : text;
}

function normalized(value) {
  return String(value || "").toLowerCase().trim();
}

function isInternship(job) {
  return normalized(job.employmentType).includes("intern") ||
    normalized(getSeniority(job)).includes("intern");
}

function isFreelance(job) {
  const type = normalized(job.employmentType);
  return type.includes("freelance") || type.includes("self-employed");
}

function isEntry(job) {
  const seniority = normalized(getSeniority(job));
  const title = normalized(job.title);
  return seniority.includes("entry") ||
    seniority.includes("junior") ||
    seniority.includes("associate") ||
    title.includes("entry level") ||
    title.includes("junior ");
}

function isExperienced(job) {
  const seniority = normalized(getSeniority(job));
  return seniority.includes("senior") ||
    seniority.includes("lead") ||
    seniority.includes("manager") ||
    seniority.includes("director") ||
    seniority.includes("executive") ||
    seniority.includes("mid") ||
    seniority.includes("experienced");
}

function matchesCategory(job, category) {
  if (category === "all") return true;
  if (category === "entry") return isEntry(job);
  if (category === "experienced") return isExperienced(job);
  if (category === "internship") return isInternship(job);
  if (category === "freelance") return isFreelance(job);
  return true;
}

function matchesCountry(job, selectedCountry) {
  if (!selectedCountry) return true;

  const restrictions = Array.isArray(job.locationRestrictions)
    ? job.locationRestrictions.map(normalized)
    : [];

  // An empty restriction list means the listing has no country restriction.
  if (!restrictions.length) return true;

  return restrictions.includes(normalized(selectedCountry));
}

function safeApplyURL(value) {
  try {
    const url = new URL(String(value || ""));
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch (_) {}
  return "";
}

function sanitizeDescription(html) {
  if (!html) return "<p>No detailed description was supplied for this listing.</p>";

  const parser = new DOMParser();
  const doc = parser.parseFromString(String(html), "text/html");

  doc.querySelectorAll("script,style,iframe,object,embed,form,button,svg,video,audio").forEach(el => el.remove());

  doc.body.querySelectorAll("*").forEach(el => {
    [...el.attributes].forEach(attr => {
      const name = attr.name.toLowerCase();
      const value = attr.value.trim().toLowerCase();

      if (name.startsWith("on") || name === "style" || name === "srcdoc") {
        el.removeAttribute(attr.name);
      }

      if ((name === "href" || name === "src") &&
          (value.startsWith("javascript:") || value.startsWith("data:"))) {
        el.removeAttribute(attr.name);
      }
    });

    if (el.tagName === "A") {
      const href = el.getAttribute("href") || "";
      if (href.startsWith("http://") || href.startsWith("https://")) {
        el.setAttribute("target", "_blank");
        el.setAttribute("rel", "noopener noreferrer");
      } else {
        el.removeAttribute("href");
      }
    }
  });

  return doc.body.innerHTML || "<p>No detailed description was supplied for this listing.</p>";
}

function createJobCard(job, index) {
  const salary = formatSalary(job);
  const salaryKnown = salary !== "Salary not specified";
  const employment = job.employmentType || "Remote";
  const seniority = getSeniority(job);
  const location = getLocations(job);
  const badgeType = isInternship(job) ? "Internship" : employment;

  return `
    <article class="job-card">
      <div class="job-card-top">
        ${logoHTML(job)}
        <div class="job-heading">
          <h3>${escapeHTML(job.title || "Remote opportunity")}</h3>
          <div class="company-name">${escapeHTML(job.companyName || "Company")}</div>
        </div>
      </div>

      <div class="job-badges">
        <span class="job-badge blue">${escapeHTML(badgeType)}</span>
        <span class="job-badge">${escapeHTML(seniority)}</span>
        <span class="job-badge">${escapeHTML(location.length > 48 ? location.slice(0, 45) + "..." : location)}</span>
      </div>

      <p class="job-excerpt">${escapeHTML(getExcerpt(job))}</p>

      <div class="job-card-bottom">
        <div class="salary-text${salaryKnown ? "" : " muted"}">${escapeHTML(salary)}</div>
        <div class="job-actions">
          <button class="details-button" type="button" data-details="${index}">Details</button>
          ${safeApplyURL(job.applicationLink)
            ? `<a class="apply-button" href="${escapeHTML(safeApplyURL(job.applicationLink))}" target="_blank" rel="noopener noreferrer">Apply ↗</a>`
            : `<button class="apply-button" type="button" disabled title="Application link unavailable">Apply</button>`}
        </div>
      </div>
    </article>`;
}

function applyFilters() {
  const query = normalized(searchInput.value);
  const country = countrySelect.value;
  const type = normalized(typeSelect.value);

  let list = state.jobs.filter(job => {
    const searchable = [
      job.title,
      job.companyName,
      job.excerpt,
      cleanText(job.description),
      ...(Array.isArray(job.categories) ? job.categories : []),
      ...(Array.isArray(job.parentCategories) ? job.parentCategories : [])
    ].join(" ").toLowerCase();

    const queryMatch = !query || searchable.includes(query);
    const countryMatch = matchesCountry(job, country);
    const typeMatch = !type || normalized(job.employmentType).includes(type);
    const categoryMatch = matchesCategory(job, state.category);

    return queryMatch && countryMatch && typeMatch && categoryMatch;
  });

  if (sortSelect.value === "salary") {
    list.sort((a, b) => {
      const salaryA = Number(a.maxSalary || a.minSalary || 0);
      const salaryB = Number(b.maxSalary || b.minSalary || 0);
      return salaryB - salaryA;
    });
  } else if (sortSelect.value === "company") {
    list.sort((a, b) => String(a.companyName || "").localeCompare(String(b.companyName || "")));
  } else {
    list.sort((a, b) => Number(b.pubDate || 0) - Number(a.pubDate || 0));
  }

  state.filtered = list;
  state.page = 1;
  renderJobs();
}

function renderJobs() {
  const total = state.filtered.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  state.page = Math.min(state.page, pages);

  const start = (state.page - 1) * PAGE_SIZE;
  const visible = state.filtered.slice(start, start + PAGE_SIZE);

  $("totalJobs").textContent = total.toLocaleString();
  $("heroJobCount").textContent = `${state.jobs.length.toLocaleString()}+`;
  $("resultsText").textContent = total
    ? `Showing ${start + 1}–${Math.min(start + PAGE_SIZE, total)} of ${total} opportunities`
    : "No matching opportunities found";
  $("pageText").textContent = total ? `Page ${state.page} of ${pages}` : "";

  jobList.innerHTML = visible.map((job, i) => createJobCard(job, start + i)).join("");
  emptyState.hidden = total !== 0;
  jobList.hidden = total === 0;

  renderPagination(pages);
}

function renderPagination(pages) {
  if (!state.filtered.length) {
    pagination.innerHTML = "";
    return;
  }

  let html = `<button class="page-button" data-page="${state.page - 1}" ${state.page === 1 ? "disabled" : ""}>‹</button>`;

  const first = Math.max(1, state.page - 2);
  const last = Math.min(pages, state.page + 2);

  if (first > 1) {
    html += `<button class="page-button" data-page="1">1</button>`;
    if (first > 2) html += `<span class="page-button" disabled>…</span>`;
  }

  for (let page = first; page <= last; page++) {
    html += `<button class="page-button${page === state.page ? " active" : ""}" data-page="${page}">${page}</button>`;
  }

  if (last < pages) {
    if (last < pages - 1) html += `<span class="page-button" disabled>…</span>`;
    html += `<button class="page-button" data-page="${pages}">${pages}</button>`;
  }

  html += `<button class="page-button" data-page="${state.page + 1}" ${state.page === pages ? "disabled" : ""}>›</button>`;
  pagination.innerHTML = html;
}

function openJobDetails(index) {
  const job = state.filtered[index];
  if (!job) return;

  const applyURL = safeApplyURL(job.applicationLink);
  const locations = getLocations(job);
  const categories = Array.isArray(job.categories) ? job.categories.slice(0, 5) : [];

  $("jobModalContent").innerHTML = `
    <div class="modal-job-header">
      ${logoHTML(job, true)}
      <div>
        <h2 id="modalTitle">${escapeHTML(job.title || "Remote opportunity")}</h2>
        <div class="modal-company">${escapeHTML(job.companyName || "Company")}</div>
      </div>
    </div>

    <div class="modal-meta">
      <span>${escapeHTML(job.employmentType || "Remote")}</span>
      <span>${escapeHTML(getSeniority(job))}</span>
      <span>Posted ${escapeHTML(formatDate(job.pubDate))}</span>
    </div>

    <div class="modal-salary">${escapeHTML(formatSalary(job))}</div>

    <h3 class="modal-section-title">Location eligibility</h3>
    <p class="job-description">${escapeHTML(locations)}</p>

    <h3 class="modal-section-title">About this opportunity</h3>
    <div class="job-description">${sanitizeDescription(job.description || job.excerpt || "")}</div>

    ${categories.length ? `<h3 class="modal-section-title">Categories</h3><p class="job-description">${categories.map(escapeHTML).join(" · ")}</p>` : ""}

    ${applyURL
      ? `<a class="button button-primary modal-apply" href="${escapeHTML(applyURL)}" target="_blank" rel="noopener noreferrer">Continue to employer application ↗</a>`
      : `<p class="job-description">An application link is not available for this listing.</p>`}
  `;

  $("jobModal").classList.add("open");
  $("jobModal").setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
}

function closeModal(id) {
  const modal = $(id);
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");

  if (!$("jobModal").classList.contains("open") && !$("toolModal").classList.contains("open")) {
    document.body.style.overflow = "";
  }
}

function resetFilters() {
  searchInput.value = "";
  countrySelect.value = "";
  typeSelect.value = "";
  sortSelect.value = "newest";
  state.category = "all";

  document.querySelectorAll(".filter-chip").forEach(button => {
    button.classList.toggle("active", button.dataset.category === "all");
  });

  applyFilters();
}

const careerGuides = {
  cv: {
    title: "Improve your CV",
    intro: "A clear CV makes it easier for employers to understand your strengths.",
    items: [
      "Keep your CV easy to scan, ideally one or two pages.",
      "Add a short professional summary tailored to the role.",
      "Show achievements and results, not only daily responsibilities.",
      "Include relevant skills, tools and work experience.",
      "Check spelling, dates and contact details before applying."
    ]
  },
  interview: {
    title: "Prepare for interviews",
    intro: "A little preparation can help you communicate with confidence.",
    items: [
      "Read the job description and research the company.",
      "Prepare examples of problems you solved at work.",
      "Test your internet, camera, microphone and quiet workspace.",
      "Prepare thoughtful questions about the role and team.",
      "Send a short thank-you message after the interview."
    ]
  },
  remote: {
    title: "Remote work checklist",
    intro: "Remote employers often look for people who can work independently and communicate clearly.",
    items: [
      "Set up a reliable internet connection and a quiet workspace.",
      "Be comfortable using video calls and team communication tools.",
      "Plan your workday and communicate progress clearly.",
      "Check the employer's time-zone and country requirements.",
      "Keep your CV and professional profiles up to date."
    ]
  }
};

function openCareerGuide(key) {
  const guide = careerGuides[key];
  if (!guide) return;

  $("toolModalContent").innerHTML = `
    <h2 id="toolModalTitle">${escapeHTML(guide.title)}</h2>
    <p>${escapeHTML(guide.intro)}</p>
    <ul>${guide.items.map(item => `<li>${escapeHTML(item)}</li>`).join("")}</ul>
  `;

  $("toolModal").classList.add("open");
  $("toolModal").setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
}

async function loadJobs() {
  try {
    const response = await fetch(`${JOBS_URL}?v=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`Job feed returned ${response.status}`);

    const data = await response.json();
    if (!data || !Array.isArray(data.jobs)) throw new Error("Job feed format is not valid");

    state.jobs = data.jobs.filter(job => job && typeof job === "object");
    state.filtered = [...state.jobs];

    $("resultsText").textContent = "Job feed connected";
    applyFilters();
  } catch (error) {
    console.error("Workvique job feed error:", error);
    $("totalJobs").textContent = "0";
    $("heroJobCount").textContent = "0";
    jobList.hidden = true;
    emptyState.hidden = false;
    emptyState.innerHTML = `
      <div class="empty-icon">!</div>
      <h3>We couldn't load the job feed</h3>
      <p>Please refresh the page in a moment. If the issue continues, contact workviquejobs@gmail.com.</p>
      <button class="button button-primary" id="retryJobs">Try again</button>
    `;
    $("resultsText").textContent = "Job feed unavailable";
    $("retryJobs").addEventListener("click", loadJobs);
  }
}

/* Search and filters */
searchInput.addEventListener("input", applyFilters);
countrySelect.addEventListener("change", applyFilters);
typeSelect.addEventListener("change", applyFilters);
sortSelect.addEventListener("change", applyFilters);

$("categoryFilters").addEventListener("click", event => {
  const button = event.target.closest("[data-category]");
  if (!button) return;

  state.category = button.dataset.category;
  document.querySelectorAll(".filter-chip").forEach(chip => {
    chip.classList.toggle("active", chip === button);
  });
  applyFilters();
});

$("resetFilters").addEventListener("click", resetFilters);
$("emptyReset").addEventListener("click", resetFilters);

jobList.addEventListener("click", event => {
  const button = event.target.closest("[data-details]");
  if (!button) return;
  openJobDetails(Number(button.dataset.details));
});

pagination.addEventListener("click", event => {
  const button = event.target.closest("[data-page]");
  if (!button || button.disabled) return;

  const page = Number(button.dataset.page);
  if (!Number.isFinite(page) || page < 1) return;

  state.page = page;
  renderJobs();
  $("jobs").scrollIntoView({ behavior: "smooth", block: "start" });
});

/* Mobile navigation */
$("menuToggle").addEventListener("click", () => {
  const nav = $("mainNav");
  const isOpen = nav.classList.toggle("open");
  $("menuToggle").setAttribute("aria-expanded", String(isOpen));
});

$("mainNav").addEventListener("click", event => {
  if (event.target.closest("a")) {
    $("mainNav").classList.remove("open");
    $("menuToggle").setAttribute("aria-expanded", "false");
  }
});

/* Modals */
$("closeJobModal").addEventListener("click", () => closeModal("jobModal"));
$("closeToolModal").addEventListener("click", () => closeModal("toolModal"));

["jobModal", "toolModal"].forEach(id => {
  $(id).addEventListener("click", event => {
    if (event.target === $(id)) closeModal(id);
  });
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeModal("jobModal");
    closeModal("toolModal");
  }
});

/* Career tools */
document.querySelectorAll("[data-tool]").forEach(button => {
  button.addEventListener("click", () => openCareerGuide(button.dataset.tool));
});

/* CV picker: local file information only, no upload or AI analysis */
$("cvInput").addEventListener("change", event => {
  const file = event.target.files && event.target.files[0];
  if (!file) {
    $("cvFeedback").textContent = "No file selected.";
    return;
  }

  const allowed = /\.(pdf|doc|docx)$/i.test(file.name);
  if (!allowed) {
    $("cvFeedback").textContent = "Please choose a PDF, DOC or DOCX file.";
    event.target.value = "";
    return;
  }

  const size = file.size < 1024 * 1024
    ? `${Math.max(1, Math.round(file.size / 1024))} KB`
    : `${(file.size / (1024 * 1024)).toFixed(2)} MB`;

  $("cvFeedback").textContent = `Selected: ${file.name} (${size}). Your file stays on this device. Use the CV checklist above to review it.`;
});

$("year").textContent = new Date().getFullYear();

loadJobs();
