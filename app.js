
const state = {
  jobs: [],
  country: "Worldwide",
  type: "All",
  search: ""
};

const $ = (selector) => document.querySelector(selector);

const find = (...selectors) => {
  for (const selector of selectors) {
    const element = $(selector);
    if (element) return element;
  }
  return null;
};

function clean(value) {
  return String(value || "").trim();
}

function getJobType(job) {
  return clean(job.type || job.employmentType || job.jobType || "Other");
}

function getLocation(job) {
  return clean(job.location || job.locationRestrictions || job.countries || "Worldwide");
}

function isExpired(job) {
  if (!job.expiry || !job.expiredAt) return false;
  return new Date(job.expiry).getTime() < Date.now();
}

function countryMatches(job, country) {
  if (country === "Worldwide") return true;

  const location = getLocation(job).toLowerCase();
  const selected = country.toLowerCase();

  if (!location || location.includes("worldwide") ||
      location.includes("anywhere") || location.includes("global")) {
    return true;
  }

  return location.includes(selected);
}

function typeMatches(job, type) {
  if (type === "All") return true;

  const value = getJobType(job).toLowerCase();
  const selected = type.toLowerCase();

  if (selected === "entry") {
    return /entry|junior|graduate|trainee/.test(value);
  }

  if (selected === "experienced") {
    return /senior|experienced|lead|manager/.test(value);
  }

  return value.includes(selected);
}

function renderJobs() {
  const container = find(
    "#jobsGrid",
    "#jobGrid",
    ".jobs-grid",
    "[data-jobs-grid]"
  );

  if (!container) {
    console.warn("Jobs container not found in HTML.");
    return;
  }

  const filtered = state.jobs.filter(job => {
    if (isExpired(job)) return false;

    const title = clean(job.title).toLowerCase();
    const company = clean(job.company || job.organization || job.companyName).toLowerCase();
    const description = clean(job.description).toLowerCase();

    const matchesSearch =
      !state.search ||
      title.includes(state.search) ||
      company.includes(state.search) ||
      description.includes(state.search);

    return matchesSearch &&
      countryMatches(job, state.country) &&
      typeMatches(job, state.type);
  });

  if (!filtered.length) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>No matching jobs found</h3>
        <p>Try another country or search term.</p>
      </div>`;
  } else {
    container.innerHTML = filtered.map(job => {
      const title = clean(job.title) || "Remote Opportunity";
      const company = clean(job.company || job.organization || job.companyName) || "Company";
      const location = getLocation(job);
      const type = getJobType(job);
      const salary = clean(job.salary || job.salaryRange);
      const url = clean(job.applicationUrl || job.url || job.applyUrl || job.link);
      const safeUrl = /^https?:\/\//i.test(url) ? url : "#";

      return `
        <article class="job-card">
          <div class="job-card-top">
            <span class="job-type">${type}</span>
            <span class="job-location">${location}</span>
          </div>
          <h3>${escapeHTML(title)}</h3>
          <p class="job-company">${escapeHTML(company)}</p>
          ${salary ? `<p class="job-salary">${escapeHTML(salary)}</p>` : ""}
          <a class="job-apply" href="${escapeHTML(safeUrl)}"
             target="_blank" rel="noopener noreferrer">
             View opportunity ↗
          </a>
        </article>`;
    }).join("");
  }

  const count = find("#jobCount", "#jobsCount", "[data-job-count]");
  if (count) count.textContent = filtered.length;
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

async function loadJobs() {
  const container = find(
    "#jobsGrid",
    "#jobGrid",
    ".jobs-grid",
    "[data-jobs-grid]"
  );

  try {
    const response = await fetch("./jobs.json?update=" + Date.now());

    if (!response.ok) throw new Error("Jobs file could not be loaded.");

    const data = await response.json();
    state.jobs = Array.isArray(data) ? data : (data.jobs || []);

    renderJobs();
  } catch (error) {
    console.error(error);

    if (container) {
      container.innerHTML = `
        <div class="empty-state">
          <h3>Jobs are temporarily unavailable</h3>
          <p>Please refresh the page in a little while.</p>
        </div>`;
    }
  }
}

function setupFilters() {
  const search = find("#jobSearch", "#searchInput", "[data-job-search]");
  const country = find("#countryFilter", "#countrySelect", "[data-country-filter]");
  const type = find("#jobTypeFilter", "#typeFilter", "[data-type-filter]");

  if (search) {
    search.addEventListener("input", event => {
      state.search = event.target.value.trim().toLowerCase();
      renderJobs();
    });
  }

  if (country) {
    country.addEventListener("change", event => {
      state.country = event.target.value || "Worldwide";
      renderJobs();
    });
  }

  if (type) {
    type.addEventListener("change", event => {
      state.type = event.target.value || "All";
      renderJobs();
    });
  }

  document.querySelectorAll("[data-job-category]").forEach(button => {
    button.addEventListener("click", () => {
      state.type = button.dataset.jobCategory || "All";
      document.querySelectorAll("[data-job-category]").forEach(item => {
        item.classList.remove("active");
      });
      button.classList.add("active");
      renderJobs();
    });
  });
}

function setupCV() {
  const input = find("#cvFile", "#resumeFile", "[data-cv-input]");
  const output = find("#cvFileName", "#resumeFileName", "[data-cv-name]");

  if (!input) return;

  input.addEventListener("change", () => {
    const file = input.files && input.files[0];
    if (!file || !output) return;

    output.textContent = `${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
  });
}

function setupAssistant() {
  const form = find("#assistantForm", "[data-assistant-form]");
  const input = find("#assistantInput", "[data-assistant-input]");
  const messages = find("#assistantMessages", "[data-assistant-messages]");

  if (!form || !input || !messages) return;

  form.addEventListener("submit", event => {
    event.preventDefault();

    const question = input.value.trim();
    if (!question) return;

    const message = document.createElement("p");
    message.className = "assistant-user-message";
    message.textContent = question;
    messages.appendChild(message);

    const reply = document.createElement("p");
    reply.className = "assistant-reply";
    reply.textContent =
      "Thanks for your question! I’m a website preview assistant right now. Explore the job listings and choose opportunities that match your experience.";

    messages.appendChild(reply);
    input.value = "";
    messages.scrollTop = messages.scrollHeight;
  });
}

document.addEventListener("DOMContentLoaded", () => {
  setupFilters();
  setupCV();
  setupAssistant();
  loadJobs();
});
