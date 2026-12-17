
"use strict";

/* WORKVIQUE — JOB SEARCH + CV MATCHING */

const JOBS_URL = "jobs.json";
const PAGE_SIZE = 8;

const state = {
  jobs: [],
  filtered: [],
  page: 1,
  category: "all",
  cvText: "",
  cvSkills: []
};

const $ = id => document.getElementById(id);

const countries = [
  "Afghanistan","Albania","Algeria","Andorra","Angola","Antigua and Barbuda",
  "Argentina","Armenia","Australia","Austria","Azerbaijan","Bahamas","Bahrain",
  "Bangladesh","Barbados","Belarus","Belgium","Belize","Benin","Bhutan",
  "Bolivia","Bosnia and Herzegovina","Botswana","Brazil","Brunei","Bulgaria",
  "Burkina Faso","Burundi","Cambodia","Cameroon","Canada","Cape Verde",
  "Central African Republic","Chad","Chile","China","Colombia","Comoros",
  "Costa Rica","Croatia","Cuba","Cyprus","Czech Republic","Democratic Republic of the Congo",
  "Denmark","Djibouti","Dominica","Dominican Republic","Ecuador","Egypt",
  "El Salvador","Equatorial Guinea","Eritrea","Estonia","Eswatini","Ethiopia",
  "Fiji","Finland","France","Gabon","Gambia","Georgia","Germany","Ghana",
  "Greece","Grenada","Guatemala","Guinea","Guinea-Bissau","Guyana","Haiti",
  "Honduras","Hungary","Iceland","India","Indonesia","Iran","Iraq","Ireland",
  "Israel","Italy","Jamaica","Japan","Jordan","Kazakhstan","Kenya","Kiribati",
  "Kosovo","Kuwait","Kyrgyzstan","Laos","Latvia","Lebanon","Lesotho","Liberia",
  "Libya","Liechtenstein","Lithuania","Luxembourg","Madagascar","Malawi",
  "Malaysia","Maldives","Mali","Malta","Marshall Islands","Mauritania",
  "Mauritius","Mexico","Micronesia","Moldova","Monaco","Mongolia","Montenegro",
  "Morocco","Mozambique","Myanmar","Namibia","Nauru","Nepal","Netherlands",
  "New Zealand","Nicaragua","Niger","Nigeria","North Korea","North Macedonia",
  "Norway","Oman","Pakistan","Palau","Palestine","Panama","Papua New Guinea",
  "Paraguay","Peru","Philippines","Poland","Portugal","Qatar","Republic of the Congo",
  "Romania","Russia","Rwanda","Saint Kitts and Nevis","Saint Lucia",
  "Saint Vincent and the Grenadines","Samoa","San Marino","Sao Tome and Principe",
  "Saudi Arabia","Senegal","Serbia","Seychelles","Sierra Leone","Singapore",
  "Slovakia","Slovenia","Solomon Islands","Somalia","South Africa","South Korea",
  "South Sudan","Spain","Sri Lanka","Sudan","Suriname","Sweden","Switzerland",
  "Syria","Taiwan","Tajikistan","Tanzania","Thailand","Timor-Leste","Togo",
  "Tonga","Trinidad and Tobago","Tunisia","Turkey","Turkmenistan","Tuvalu",
  "Uganda","Ukraine","United Arab Emirates","United Kingdom","United States",
  "Uruguay","Uzbekistan","Vanuatu","Vatican City","Venezuela","Vietnam",
  "Yemen","Zambia","Zimbabwe"
];

/* CV skill dictionary */
const skillDictionary = [
  "javascript","typescript","python","java","c++","c#","php","ruby","go",
  "react","angular","vue","node.js","html","css","wordpress","web development",
  "mobile development","android","ios","flutter","swift","kotlin",
  "ui design","ux design","figma","graphic design","photoshop","illustrator",
  "canva","video editing","capcut","premiere pro","after effects",
  "digital marketing","seo","sem","social media marketing","content marketing",
  "email marketing","google ads","facebook ads","copywriting","content writing",
  "technical writing","blog writing","data analysis","data analytics",
  "excel","power bi","tableau","sql","machine learning","artificial intelligence",
  "deep learning","data science","statistics","accounting","bookkeeping",
  "financial analysis","customer service","customer support","sales",
  "lead generation","business development","project management",
  "product management","team management","human resources","recruitment",
  "virtual assistant","administration","communication","research",
  "quality assurance","software testing","manual testing","automation testing",
  "cybersecurity","networking","cloud computing","aws","azure","docker",
  "kubernetes","linux","git","github","figma","shopify","ecommerce",
  "operations","logistics","supply chain","teaching","tutoring",
  "translation","proofreading","data entry","microsoft office",
  "problem solving","time management","salesforce","crm"
];

const $safe = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
}[ch]));

const cleanText = value =>
  String(value ?? "").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();

const norm = value =>
  String(value ?? "").toLowerCase().trim().replace(/&/g,"and");

function companyInitials(name) {
  return String(name || "Company").trim().split(/\s+/)
    .filter(Boolean).slice(0,2).map(x => x[0]).join("").toUpperCase();
}

function logoHTML(job, large = false) {
  const name = $safe(job.companyName || "Company");
  const logo = String(job.companyLogo || "").trim();

  if (logo && /^https:\/\/[^ ]+$/i.test(logo)) {
    return `<div class="company-logo${large ? " large-logo" : ""}">
      <img src="${$safe(logo)}" alt="${name} logo" loading="lazy"
      onerror="this.parentElement.textContent='${$safe(companyInitials(job.companyName))}'">
    </div>`;
  }

  return `<div class="company-logo${large ? " large-logo" : ""}">${$safe(companyInitials(job.companyName))}</div>`;
}

function formatSalary(job) {
  const min = Number(job.minSalary);
  const max = Number(job.maxSalary);

  if ((!min || min <= 0) && (!max || max <= 0)) return "Salary not specified";

  const currency = String(job.currency || "USD").toUpperCase();
  const fmt = new Intl.NumberFormat("en-US",{maximumFractionDigits:0});
  const amount = min > 0 && max > 0
    ? `${fmt.format(min)} – ${fmt.format(max)}`
    : fmt.format(min > 0 ? min : max);

  const period = norm(job.salaryPeriod);
  let suffix = "";
  if (period.includes("year") || period.includes("annual")) suffix = " / year";
  else if (period.includes("month")) suffix = " / month";
  else if (period.includes("hour")) suffix = " / hour";
  else if (period.includes("week")) suffix = " / week";

  return `${currency} ${amount}${suffix}`;
}

function formatDate(value) {
  const n = Number(value);
  if (!n) return "Recently listed";
  const d = new Date(n * 1000);
  return Number.isNaN(d.getTime()) ? "Recently listed" :
    d.toLocaleDateString("en-US",{day:"numeric",month:"short",year:"numeric"});
}

function getLocations(job) {
  const list = Array.isArray(job.locationRestrictions)
    ? job.locationRestrictions.filter(Boolean) : [];
  return list.length ? list.join(", ") : "Worldwide / location flexible";
}

function getSeniority(job) {
  return Array.isArray(job.seniority)
    ? job.seniority.join(", ")
    : String(job.seniority || "Not specified");
}

function getExcerpt(job) {
  const value = cleanText(job.excerpt || job.description || "");
  return value ? (value.length > 165 ? value.slice(0,162) + "..." : value)
    : "Open the job details to learn more about this opportunity.";
}

function isInternship(job) {
  return norm(job.employmentType).includes("intern") ||
    norm(getSeniority(job)).includes("intern");
}

function isFreelance(job) {
  return norm(job.employmentType).includes("freelance") ||
    norm(job.employmentType).includes("self-employed");
}

function isEntry(job) {
  const s = norm(getSeniority(job));
  const t = norm(job.title);
  return ["entry","junior","associate"].some(x => s.includes(x)) ||
    t.includes("entry level") || t.includes("junior ");
}

function isExperienced(job) {
  const s = norm(getSeniority(job));
  return ["senior","lead","manager","director","executive","mid","experienced"]
    .some(x => s.includes(x));
}

/* Country matching */
const countryAliases = {
  "united states of america":"united states",
  "usa":"united states",
  "us":"united states",
  "uk":"united kingdom",
  "great britain":"united kingdom",
  "uae":"united arab emirates",
  "south korea":"south korea",
  "czechia":"czech republic",
  "the netherlands":"netherlands",
  "viet nam":"vietnam",
  "russian federation":"russia",
  "turkiye":"turkey"
};

function countryKey(value) {
  const v = norm(value);
  return countryAliases[v] || v;
}

function matchesCountry(job, selected) {
  if (!selected) return true;
  const restrictions = Array.isArray(job.locationRestrictions)
    ? job.locationRestrictions : [];

  // Empty restrictions mean no specific country restriction was supplied.
  if (!restrictions.length) return true;

  return restrictions.some(country => countryKey(country) === countryKey(selected));
}

function isCategoryMatch(job) {
  if (state.category === "all") return true;
  if (state.category === "entry") return isEntry(job);
  if (state.category === "experienced") return isExperienced(job);
  if (state.category === "internship") return isInternship(job);
  if (state.category === "freelance") return isFreelance(job);
  return true;
}

function safeApplyURL(value) {
  try {
    const url = new URL(String(value || ""));
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch (_) {}
  return "";
}

function sanitizeDescription(html) {
  if (!html) return "<p>No detailed description was supplied.</p>";

  const doc = new DOMParser().parseFromString(String(html),"text/html");
  doc.querySelectorAll("script,style,iframe,object,embed,form,button,svg,video,audio")
    .forEach(el => el.remove());

  doc.body.querySelectorAll("*").forEach(el => {
    [...el.attributes].forEach(attr => {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith("on") || name === "style" || name === "srcdoc") {
        el.removeAttribute(attr.name);
      }
      if ((name === "href" || name === "src") &&
          (val.startsWith("javascript:") || val.startsWith("data:"))) {
        el.removeAttribute(attr.name);
      }
    });

    if (el.tagName === "A") {
      const href = el.getAttribute("href") || "";
      if (/^https?:\/\//i.test(href)) {
        el.setAttribute("target","_blank");
        el.setAttribute("rel","noopener noreferrer");
      } else {
        el.removeAttribute("href");
      }
    }
  });

  return doc.body.innerHTML || "<p>No detailed description was supplied.</p>";
}

/* Job cards */
function createJobCard(job, index) {
  const salary = formatSalary(job);
  const apply = safeApplyURL(job.applicationLink);
  const employment = job.employmentType || "Remote";
  const location = getLocations(job);
  const badge = isInternship(job) ? "Internship" : employment;

  return `
    <article class="job-card">
      <div class="job-card-top">
        ${logoHTML(job)}
        <div class="job-heading">
          <h3>${$safe(job.title || "Remote opportunity")}</h3>
          <div class="company-name">${$safe(job.companyName || "Company")}</div>
        </div>
      </div>
      <div class="job-badges">
        <span class="job-badge blue">${$safe(badge)}</span>
        <span class="job-badge">${$safe(getSeniority(job))}</span>
        <span class="job-badge">${$safe(location.length > 48 ? location.slice(0,45)+"..." : location)}</span>
      </div>
      <p class="job-excerpt">${$safe(getExcerpt(job))}</p>
      <div class="job-card-bottom">
        <div class="salary-text${salary === "Salary not specified" ? " muted" : ""}">${$safe(salary)}</div>
        <div class="job-actions">
          <button class="details-button" type="button" data-details="${index}">Details</button>
          ${apply
            ? `<a class="apply-button" href="${$safe(apply)}" target="_blank" rel="noopener noreferrer">Apply ↗</a>`
            : `<button class="apply-button" type="button" disabled>Apply</button>`}
        </div>
      </div>
    </article>`;
}

/* Search and filtering */
function applyFilters() {
  const query = norm($("searchInput").value);
  const country = $("countrySelect").value;
  const type = norm($("typeSelect").value);

  let list = state.jobs.filter(job => {
    const searchable = norm([
      job.title,job.companyName,job.excerpt,cleanText(job.description),
      ...(job.categories || []),...(job.parentCategories || [])
    ].join(" "));

    return (!query || searchable.includes(query)) &&
      matchesCountry(job,country) &&
      (!type || norm(job.employmentType).includes(type)) &&
      isCategoryMatch(job);
  });

  if ($("sortSelect").value === "salary") {
    list.sort((a,b) => Number(b.maxSalary || b.minSalary || 0) -
      Number(a.maxSalary || a.minSalary || 0));
  } else if ($("sortSelect").value === "company") {
    list.sort((a,b) => String(a.companyName || "").localeCompare(String(b.companyName || "")));
  } else {
    list.sort((a,b) => Number(b.pubDate || 0) - Number(a.pubDate || 0));
  }

  state.filtered = list;
  state.page = 1;
  renderJobs();
}

function renderJobs() {
  const total = state.filtered.length;
  const pages = Math.max(1,Math.ceil(total / PAGE_SIZE));
  state.page = Math.min(state.page,pages);

  const start = (state.page - 1) * PAGE_SIZE;
  const visible = state.filtered.slice(start,start + PAGE_SIZE);

  $("totalJobs").textContent = total.toLocaleString();
  $("heroJobCount").textContent = `${state.jobs.length.toLocaleString()}+`;
  $("resultsText").textContent = total
    ? `Showing ${start+1}–${Math.min(start+PAGE_SIZE,total)} of ${total} opportunities`
    : "No matching opportunities found";
  $("pageText").textContent = total ? `Page ${state.page} of ${pages}` : "";

  $("jobList").innerHTML = visible.map((job,i) => createJobCard(job,start+i)).join("");
  $("emptyState").hidden = total !== 0;
  $("jobList").hidden = total === 0;
  renderPagination(pages);
}

function renderPagination(pages) {
  const holder = $("pagination");
  if (!state.filtered.length) {
    holder.innerHTML = "";
    return;
  }

  let html = `<button class="page-button" data-page="${state.page-1}" ${state.page===1?"disabled":""}>‹</button>`;
  const first = Math.max(1,state.page-2);
  const last = Math.min(pages,state.page+2);

  if (first > 1) {
    html += `<button class="page-button" data-page="1">1</button>`;
    if (first > 2) html += `<span class="page-button">…</span>`;
  }

  for (let p=first;p<=last;p++) {
    html += `<button class="page-button${p===state.page?" active":""}" data-page="${p}">${p}</button>`;
  }

  if (last < pages) {
    if (last < pages-1) html += `<span class="page-button">…</span>`;
    html += `<button class="page-button" data-page="${pages}">${pages}</button>`;
  }

  html += `<button class="page-button" data-page="${state.page+1}" ${state.page===pages?"disabled":""}>›</button>`;
  holder.innerHTML = html;
}

function openJobDetails(index) {
  const job = state.filtered[index];
  if (!job) return;

  const apply = safeApplyURL(job.applicationLink);
  const cats = Array.isArray(job.categories) ? job.categories.slice(0,6) : [];

  $("jobModalContent").innerHTML = `
    <div class="modal-job-header">
      ${logoHTML(job,true)}
      <div>
        <h2 id="modalTitle">${$safe(job.title || "Remote opportunity")}</h2>
        <div class="modal-company">${$safe(job.companyName || "Company")}</div>
      </div>
    </div>
    <div class="modal-meta">
      <span>${$safe(job.employmentType || "Remote")}</span>
      <span>${$safe(getSeniority(job))}</span>
      <span>Posted ${$safe(formatDate(job.pubDate))}</span>
    </div>
    <div class="modal-salary">${$safe(formatSalary(job))}</div>
    <h3 class="modal-section-title">Location eligibility</h3>
    <p class="job-description">${$safe(getLocations(job))}</p>
    <h3 class="modal-section-title">About this opportunity</h3>
    <div class="job-description">${sanitizeDescription(job.description || job.excerpt || "")}</div>
    ${cats.length ? `<h3 class="modal-section-title">Categories</h3><p>${cats.map($safe).join(" · ")}</p>` : ""}
    ${apply
      ? `<a class="button button-primary modal-apply" href="${$safe(apply)}" target="_blank" rel="noopener noreferrer">Continue to original listing ↗</a>`
      : `<p>Application link is not available for this listing.</p>`}
  `;

  openModal("jobModal");
}

function openModal(id) {
  $(id).classList.add("open");
  $(id).setAttribute("aria-hidden","false");
  document.body.style.overflow = "hidden";
}

function closeModal(id) {
  $(id).classList.remove("open");
  $(id).setAttribute("aria-hidden","true");
  if (!$("jobModal").classList.contains("open") &&
      !$("toolModal").classList.contains("open")) {
    document.body.style.overflow = "";
  }
}

function resetFilters() {
  $("searchInput").value = "";
  $("countrySelect").value = "";
  $("typeSelect").value = "";
  $("sortSelect").value = "newest";
  state.category = "all";

  document.querySelectorAll(".filter-chip").forEach(button => {
    button.classList.toggle("active",button.dataset.category === "all");
  });

  applyFilters();
}

/* Career guides */
const careerGuides = {
  cv: {
    title:"Improve your CV",
    intro:"Make your experience easy for employers to understand.",
    items:[
      "Keep your CV clear and easy to scan, ideally one or two pages.",
      "Add a short professional summary for the role.",
      "Show achievements and results, not only responsibilities.",
      "Include relevant skills, software and tools.",
      "Check spelling, dates and contact details before applying."
    ]
  },
  interview: {
    title:"Interview preparation",
    intro:"Prepare examples that show how you work and solve problems.",
    items:[
      "Read the job description and research the company.",
      "Prepare examples of challenges you solved.",
      "Test your internet, camera and microphone.",
      "Prepare questions about the team and role.",
      "Be ready to discuss working across time zones."
    ]
  },
  remote: {
    title:"Remote work checklist",
    intro:"Show employers that you can work independently.",
    items:[
      "Arrange a reliable internet connection and quiet workspace.",
      "Be comfortable with video calls and team communication tools.",
      "Plan your workday and share progress clearly.",
      "Check country and time-zone requirements before applying.",
      "Keep your CV and professional profiles updated."
    ]
  }
};

function openCareerGuide(key) {
  const guide = careerGuides[key];
  if (!guide) return;

  $("toolModalContent").innerHTML = `
    <h2 id="toolModalTitle">${$safe(guide.title)}</h2>
    <p>${$safe(guide.intro)}</p>
    <ul>${guide.items.map(item => `<li>${$safe(item)}</li>`).join("")}</ul>
  `;
  openModal("toolModal");
}

/* Country selector */
function populateCountries() {
  const select = $("countrySelect");
  select.innerHTML = `<option value="">All countries</option>` +
    countries.map(c => `<option value="${$safe(c)}">${$safe(c)}</option>`).join("");
}

/* CV reading and local matching */
function extractSkills(text) {
  const source = norm(text);
  return skillDictionary.filter(skill => {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
    return new RegExp(`(^|[^a-z0-9+#])${escaped}([^a-z0-9+#]|$)`,"i").test(source);
  });
}

async function readPDF(file) {
  if (!window.pdfjsLib) throw new Error("PDF reader could not load. Check your internet connection and try again.");

  pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

  const bytes = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({data:bytes}).promise;
  let fullText = "";

  for (let pageNo=1; pageNo<=pdf.numPages; pageNo++) {
    const page = await pdf.getPage(pageNo);
    const content = await page.getTextContent();
    fullText += content.items.map(item => item.str).join(" ") + "\n";
  }
  return fullText;
}

async function readDOCX(file) {
  if (!window.mammoth) throw new Error("DOCX reader could not load. Check your internet connection and try again.");

  const result = await mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()});
  return result.value || "";
}

function jobMatchScore(job, skills) {
  if (!skills.length) return 0;

  const text = norm([
    job.title,job.companyName,job.excerpt,cleanText(job.description),
    ...(job.categories || []),...(job.parentCategories || [])
  ].join(" "));

  let matches = 0;
  skills.forEach(skill => {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
    if (new RegExp(`(^|[^a-z0-9+#])${escaped}([^a-z0-9+#]|$)`,"i").test(text)) {
      matches++;
    }
  });

  return Math.round((matches / skills.length) * 100);
}

function showCVMatches(skills) {
  const results = state.jobs.map(job => ({
    job,
    score:jobMatchScore(job,skills)
  })).filter(item => item.score > 0)
    .sort((a,b) => b.score-a.score)
    .slice(0,8);

  const box = $("cvResults");
  box.hidden = false;

  if (!results.length) {
    box.innerHTML = `<p>No close matches found in the current job feed. Try a CV with more skills or browse all jobs below.</p>`;
    return;
  }

  box.innerHTML = `
    <h4>Suggested jobs based on your CV</h4>
    <p>${results.length} relevant opportunities found in the current listings.</p>
    <div class="cv-match-list">
      ${results.map(item => {
        const index = state.filtered.indexOf(item.job);
        const originalIndex = state.jobs.indexOf(item.job);
        return `<div class="cv-match-item">
          <strong>${$safe(item.job.title)}</strong>
          <span>${$safe(item.job.companyName)} · ${item.score}% skill overlap</span>
          <button type="button" class="cv-view-job" data-cv-job="${originalIndex}">View opportunity →</button>
        </div>`;
      }).join("")}
    </div>
  `;
}

async function handleCVUpload(file) {
  const feedback = $("cvFeedback");
  const results = $("cvResults");

  results.hidden = true;
  state.cvText = "";
  state.cvSkills = [];

  if (!file) return;

  const extension = file.name.split(".").pop().toLowerCase();
  if (!["pdf","docx"].includes(extension)) {
    feedback.textContent = "Please choose a PDF or DOCX file.";
    return;
  }

  if (file.size > 10 * 1024 * 1024) {
    feedback.textContent = "Please choose a CV smaller than 10 MB.";
    return;
  }

  feedback.textContent = "Reading your CV on this device...";

  try {
    const text = extension === "pdf" ? await readPDF(file) : await readDOCX(file);
    if (!text.trim()) throw new Error("No readable text found. If this is a scanned image CV, try a text-based PDF.");

    state.cvText = text;
    state.cvSkills = extractSkills(text);

    if (!state.cvSkills.length) {
      feedback.textContent = "CV read successfully, but no skills from our matching list were detected. Try adding clear skill names to your CV.";
      results.hidden = false;
      results.innerHTML = "<p>We could not identify matching skills. You can still search all available jobs below.</p>";
      return;
    }

    feedback.textContent = `CV analysed in your browser. Found ${state.cvSkills.length} skills: ${state.cvSkills.slice(0,12).join(", ")}${state.cvSkills.length > 12 ? "..." : ""}`;
    showCVMatches(state.cvSkills);
  } catch (error) {
    console.error("CV reading error:",error);
    feedback.textContent = error.message || "Could not read this CV. Please try another file.";
  }
}

/* Load jobs */
async function loadJobs() {
  const list = $("jobList");
  list.innerHTML = `<div class="loading-card">Loading opportunities...</div>`;
  list.hidden = false;

  try {
    const response = await fetch(`${JOBS_URL}?v=${Date.now()}`,{cache:"no-store"});
    if (!response.ok) throw new Error(`Job feed returned ${response.status}`);

    const data = await response.json();
    if (!data || !Array.isArray(data.jobs)) throw new Error("Job feed format is not valid.");

    state.jobs = data.jobs.filter(job => job && typeof job === "object");
    state.filtered = [...state.jobs];

    $("resultsText").textContent = `Connected · ${state.jobs.length} listings loaded`;
    applyFilters();
  } catch (error) {
    console.error("Workvique job feed error:",error);
    $("totalJobs").textContent = "0";
    $("heroJobCount").textContent = "0";
    list.hidden = true;
    $("emptyState").hidden = false;
    $("emptyState").innerHTML = `
      <div class="empty-icon">!</div>
      <h3>We couldn't load the job feed</h3>
      <p>Please refresh the page. If the issue continues, contact workviquejobs@gmail.com.</p>
      <button class="button button-primary" id="retryJobs">Try again</button>
    `;
    $("resultsText").textContent = "Job feed unavailable";
    $("retryJobs").addEventListener("click",loadJobs);
  }
}

/* All controls */
function init() {
  populateCountries();
  $("year").textContent = new Date().getFullYear();

  $("searchInput").addEventListener("input",applyFilters);
  $("countrySelect").addEventListener("change",applyFilters);
  $("typeSelect").addEventListener("change",applyFilters);
  $("sortSelect").addEventListener("change",applyFilters);

  $("categoryFilters").addEventListener("click",event => {
    const button = event.target.closest("[data-category]");
    if (!button) return;

    state.category = button.dataset.category;
    document.querySelectorAll(".filter-chip").forEach(chip => {
      chip.classList.toggle("active",chip === button);
    });
    applyFilters();
  });

  $("resetFilters").addEventListener("click",resetFilters);
  $("emptyReset").addEventListener("click",resetFilters);

  $("jobList").addEventListener("click",event => {
    const button = event.target.closest("[data-details]");
    if (button) openJobDetails(Number(button.dataset.details));
  });

  $("pagination").addEventListener("click",event => {
    const button = event.target.closest("[data-page]");
    if (!button || button.disabled) return;
    const page = Number(button.dataset.page);
    if (!Number.isFinite(page)) return;
    state.page = Math.max(1,Math.min(page,Math.ceil(state.filtered.length/PAGE_SIZE)));
    renderJobs();
    $("jobs").scrollIntoView({behavior:"smooth",block:"start"});
  });

  $("closeJobModal").addEventListener("click",() => closeModal("jobModal"));
  $("closeToolModal").addEventListener("click",() => closeModal("toolModal"));

  ["jobModal","toolModal"].forEach(id => {
    $(id).addEventListener("click",event => {
      if (event.target === $(id)) closeModal(id);
    });
  });

  document.addEventListener("keydown",event => {
    if (event.key === "Escape") {
      closeModal("jobModal");
      closeModal("toolModal");
    }
  });

  document.querySelectorAll("[data-tool]").forEach(button => {
    button.addEventListener("click",() => openCareerGuide(button.dataset.tool));
  });

  $("cvInput").addEventListener("change",event => {
    handleCVUpload(event.target.files[0]);
  });

  $("cvResults").addEventListener("click",event => {
    const button = event.target.closest("[data-cv-job]");
    if (!button) return;

    const job = state.jobs[Number(button.dataset.cvJob)];
    if (!job) return;

    const filteredIndex = state.filtered.indexOf(job);
    if (filteredIndex >= 0) {
      openJobDetails(filteredIndex);
    } else {
      $("searchInput").value = "";
      $("countrySelect").value = "";
      $("typeSelect").value = "";
      state.category = "all";
      document.querySelectorAll(".filter-chip").forEach(chip => {
        chip.classList.toggle("active",chip.dataset.category === "all");
      });
      applyFilters();
      const newIndex = state.filtered.indexOf(job);
      if (newIndex >= 0) openJobDetails(newIndex);
    }
  });

  const menuToggle = $("menuToggle");
  const mainNav = $("mainNav");

  menuToggle.addEventListener("click",() => {
    const isOpen = mainNav.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded",String(isOpen));
  });

  mainNav.querySelectorAll("a").forEach(link => {
    link.addEventListener("click",() => {
      mainNav.classList.remove("open");
      menuToggle.setAttribute("aria-expanded","false");
    });
  });

  loadJobs();
}

document.addEventListener("DOMContentLoaded",init);
