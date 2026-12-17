
import fs from "node:fs";

const HIMALAYAS_API = "https://himalayas.app/jobs/api";
const JOBICY_API = "https://jobicy.com/api/jobs";

const allJobs = [];
const seen = new Set();

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function toUnix(value) {
  if (!value) return 0;

  if (typeof value === "number") {
    return value > 1000000000000
      ? Math.floor(value / 1000)
      : Math.floor(value);
  }

  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : Math.floor(parsed / 1000);
}

function addJob(job, source) {
  const identity = String(
    job.guid || job.id || job.applicationLink || job.url || ""
  ).trim();

  if (!identity) return false;

  const key = `${source}:${identity}`;

  if (seen.has(key)) return false;

  const link = job.applicationLink || job.url || "";
  const expired =
    job.expiryDate &&
    Number(job.expiryDate) > 0 &&
    Number(job.expiryDate) * 1000 < Date.now();

  if (expired) return false;

  // Also prevent the same listing appearing from both providers.
  const normalizedLink = String(link).toLowerCase().replace(/\/$/, "");
  if (normalizedLink && seen.has(`link:${normalizedLink}`)) return false;

  seen.add(key);
  if (normalizedLink) seen.add(`link:${normalizedLink}`);

  allJobs.push(job);
  return true;
}

async function fetchJSON(url, source) {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "Workvique-Remote-Jobs/1.0"
    },
    signal: AbortSignal.timeout(30000)
  });

  if (!response.ok) {
    throw new Error(`${source} API error: HTTP ${response.status}`);
  }

  return response.json();
}

/* --------------------------------
   SOURCE 1: HIMALAYAS
--------------------------------- */

async function fetchHimalayas() {
  console.log("Fetching jobs from Himalayas...");

  let cursor = null;
  let pages = 0;
  let added = 0;

  const maxPages = 25;

  while (pages < maxPages) {
    const url = new URL(HIMALAYAS_API);
    url.searchParams.set("limit", "20");

    if (cursor) {
      url.searchParams.set("cursor", cursor);
    }

    const data = await fetchJSON(url, "Himalayas");
    const jobs = Array.isArray(data.jobs) ? data.jobs : [];

    for (const original of jobs) {
      const job = {
        ...original,
        sourceName: "Himalayas",
        sourceListingUrl:
          original.applicationLink || "https://himalayas.app"
      };

      if (addJob(job, "himalayas")) added++;
    }

    pages++;
    cursor = data.nextCursor || null;

    console.log(
      `Himalayas page ${pages}: ${jobs.length} received, ${added} added`
    );

    if (!cursor || jobs.length === 0) break;

    await sleep(1200);
  }

  console.log(`Himalayas finished: ${added} new jobs.`);
  return added;
}

/* --------------------------------
   JOBICY LOCATION NORMALIZATION
--------------------------------- */

const regionCountries = {
  "usa": ["United States"],
  "us": ["United States"],
  "united states": ["United States"],
  "uk": ["United Kingdom"],
  "united kingdom": ["United Kingdom"],
  "canada": ["Canada"],
  "australia": ["Australia"],
  "india": ["India"],
  "pakistan": ["Pakistan"],
  "europe": [
    "Albania","Andorra","Austria","Belarus","Belgium","Bosnia and Herzegovina",
    "Bulgaria","Croatia","Cyprus","Czech Republic","Denmark","Estonia",
    "Finland","France","Germany","Greece","Hungary","Iceland","Ireland",
    "Italy","Kosovo","Latvia","Liechtenstein","Lithuania","Luxembourg",
    "Malta","Moldova","Monaco","Montenegro","Netherlands","North Macedonia",
    "Norway","Poland","Portugal","Romania","Russia","San Marino","Serbia",
    "Slovakia","Slovenia","Spain","Sweden","Switzerland","Ukraine",
    "United Kingdom","Vatican City"
  ],
  "asia": [
    "Afghanistan","Armenia","Azerbaijan","Bangladesh","Bhutan","Brunei",
    "Cambodia","China","Georgia","India","Indonesia","Japan","Kazakhstan",
    "Kyrgyzstan","Laos","Malaysia","Maldives","Mongolia","Myanmar","Nepal",
    "North Korea","Pakistan","Philippines","Singapore","South Korea",
    "Sri Lanka","Taiwan","Tajikistan","Thailand","Timor-Leste",
    "Turkmenistan","Uzbekistan","Vietnam"
  ],
  "apac": [
    "Australia","Bangladesh","Bhutan","Brunei","Cambodia","China","Fiji",
    "India","Indonesia","Japan","Kiribati","Laos","Malaysia","Maldives",
    "Marshall Islands","Micronesia","Mongolia","Myanmar","Nauru","Nepal",
    "New Zealand","North Korea","Pakistan","Palau","Papua New Guinea",
    "Philippines","Samoa","Singapore","Solomon Islands","South Korea",
    "Sri Lanka","Taiwan","Thailand","Timor-Leste","Tonga","Tuvalu",
    "Vanuatu","Vietnam"
  ],
  "latin america": [
    "Argentina","Belize","Bolivia","Brazil","Chile","Colombia","Costa Rica",
    "Cuba","Dominican Republic","Ecuador","El Salvador","Guatemala","Guyana",
    "Haiti","Honduras","Jamaica","Mexico","Nicaragua","Panama","Paraguay",
    "Peru","Suriname","Trinidad and Tobago","Uruguay","Venezuela"
  ],
  "south america": [
    "Argentina","Bolivia","Brazil","Chile","Colombia","Ecuador","Guyana",
    "Paraguay","Peru","Suriname","Uruguay","Venezuela"
  ],
  "africa": [
    "Algeria","Angola","Benin","Botswana","Burkina Faso","Burundi",
    "Cameroon","Cape Verde","Central African Republic","Chad","Comoros",
    "Democratic Republic of the Congo","Djibouti","Egypt","Equatorial Guinea",
    "Eritrea","Eswatini","Ethiopia","Gabon","Gambia","Ghana","Guinea",
    "Guinea-Bissau","Ivory Coast","Kenya","Lesotho","Liberia","Libya",
    "Madagascar","Malawi","Mali","Mauritania","Mauritius","Morocco",
    "Mozambique","Namibia","Niger","Nigeria","Republic of the Congo",
    "Rwanda","Senegal","Seychelles","Sierra Leone","Somalia","South Africa",
    "South Sudan","Sudan","Tanzania","Togo","Tunisia","Uganda","Zambia",
    "Zimbabwe"
  ],
  "middle east": [
    "Bahrain","Iran","Iraq","Israel","Jordan","Kuwait","Lebanon","Oman",
    "Palestine","Qatar","Saudi Arabia","Syria","Turkey",
    "United Arab Emirates","Yemen"
  ],
  "worldwide": [],
  "anywhere": [],
  "global": [],
  "remote": []
};

function normalizeLocation(value) {
  if (!value) return [];

  const raw = Array.isArray(value)
    ? value.join(",")
    : String(value);

  const parts = raw.split(/[,;|]/).map(x => x.trim()).filter(Boolean);
  const result = new Set();

  for (const part of parts) {
    const key = part.toLowerCase().trim();

    if (Object.prototype.hasOwnProperty.call(regionCountries, key)) {
      regionCountries[key].forEach(country => result.add(country));
      continue;
    }

    // Keep a country name if the feed supplies one.
    result.add(part);
  }

  return [...result];
}

/* --------------------------------
   SOURCE 2: JOBICY
--------------------------------- */

function normalizeJobicyJob(original) {
  const location = normalizeLocation(
    original.jobGeo || original.geo || original.location || ""
  );

  const types = Array.isArray(original.jobType)
    ? original.jobType
    : [original.jobType].filter(Boolean);

  const employmentType = types.map(type => {
    const t = String(type).toLowerCase();

    if (t.includes("full")) return "Full Time";
    if (t.includes("part")) return "Part Time";
    if (t.includes("intern")) return "Internship";
    if (t.includes("contract")) return "Contract";
    if (t.includes("freelance")) return "Freelance";

    return String(type);
  }).join(", ") || "Remote";

  const levels = Array.isArray(original.jobLevel)
    ? original.jobLevel
    : [original.jobLevel].filter(Boolean);

  const industries = Array.isArray(original.jobIndustry)
    ? original.jobIndustry
    : [original.jobIndustry].filter(Boolean);

  const minSalary = Number(
    original.annualSalaryMin ||
    original.salaryMin ||
    original.salary_min ||
    0
  );

  const maxSalary = Number(
    original.annualSalaryMax ||
    original.salaryMax ||
    original.salary_max ||
    0
  );

  const description =
    original.jobDescription ||
    original.description ||
    original.jobExcerpt ||
    "";

  return {
    guid: `jobicy-${original.id}`,
    title: original.jobTitle || original.title || "Remote opportunity",
    excerpt: original.jobExcerpt || "",
    companyName: original.companyName || "Company",
    companyLogo:
      typeof original.companyLogo === "string"
        ? original.companyLogo
        : "",
    employmentType,
    minSalary,
    maxSalary,
    salaryPeriod:
      original.salaryPeriod ||
      (minSalary || maxSalary ? "annual" : ""),
    seniority: levels,
    currency: original.salaryCurrency || "USD",
    locationRestrictions: location,
    timezoneRestrictions: [],
    categories: industries,
    parentCategories: [],
    description,
    pubDate: toUnix(original.pubDate),
    expiryDate: toUnix(original.expiryDate),
    applicationLink: original.url || "",
    sourceName: "Jobicy",
    sourceListingUrl: original.url || "https://jobicy.com"
  };
}

async function fetchJobicy() {
  console.log("Fetching jobs from Jobicy...");

  let cursor = null;
  let pages = 0;
  let added = 0;

  const maxPages = 20;

  while (pages < maxPages) {
    const url = new URL(JOBICY_API);
    url.searchParams.set("count", "100");

    if (cursor) {
      url.searchParams.set("cursor", cursor);
    }

    let data;

    try {
      data = await fetchJSON(url, "Jobicy");
    } catch (error) {
      // Retry once after a short wait for temporary rate limiting or network issues.
      console.warn(`Jobicy request issue: ${error.message}`);
      await sleep(3000);
      data = await fetchJSON(url, "Jobicy");
    }

    if (data.success === false) {
      throw new Error(data.error || "Jobicy returned an unsuccessful response.");
    }

    const jobs = Array.isArray(data.jobs) ? data.jobs : [];

    for (const original of jobs) {
      const normalized = normalizeJobicyJob(original);
      if (addJob(normalized, "jobicy")) added++;
    }

    pages++;
    cursor = data.nextCursor || null;

    console.log(
      `Jobicy page ${pages}: ${jobs.length} received, ${added} added`
    );

    if (!cursor) break;

    // Jobicy asks integrations to wait at least one second between pages.
    await sleep(1200);
  }

  console.log(`Jobicy finished: ${added} new jobs.`);
  return added;
}

/* --------------------------------
   RUN BOTH SOURCES
--------------------------------- */

const results = await Promise.allSettled([
  fetchHimalayas(),
  fetchJobicy()
]);

const successfulSources = results
  .map((result,index) => {
    const name = index === 0 ? "Himalayas" : "Jobicy";

    if (result.status === "fulfilled") {
      return name;
    }

    console.error(`${name} failed:`,result.reason);
    return null;
  })
  .filter(Boolean);

if (successfulSources.length === 0) {
  throw new Error(
    "Both job sources failed. Existing jobs.json has been left untouched."
  );
}

allJobs.sort((a,b) => Number(b.pubDate || 0) - Number(a.pubDate || 0));

const output = {
  source: successfulSources.join(" + "),
  sourceUrl: "https://himalayas.app | https://jobicy.com",
  fetchedAt: new Date().toISOString(),
  totalJobs: allJobs.length,
  jobs: allJobs
};

fs.writeFileSync(
  "jobs.json",
  JSON.stringify(output,null,2),
  "utf8"
);

console.log("--------------------------------");
console.log(`Sources successful: ${successfulSources.join(", ")}`);
console.log(`Total unique jobs saved: ${allJobs.length}`);
console.log("jobs.json updated successfully.");
console.log("--------------------------------");
