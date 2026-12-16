
import fs from "node:fs";

const API = "https://himalayas.app/jobs/api";
const allJobs = [];
const seen = new Set();

let cursor = null;
const maxPages = 10;

for (let page = 0; page < maxPages; page++) {
  const url = new URL(API);
  url.searchParams.set("limit", "20");

  if (cursor) {
    url.searchParams.set("cursor", cursor);
  }

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Himalayas API error: ${response.status}`);
  }

  const data = await response.json();

  for (const job of data.jobs || []) {
    if (!job.guid || seen.has(job.guid)) continue;

    const expired =
      job.expiryDate &&
      job.expiryDate * 1000 < Date.now();

    if (expired) continue;

    seen.add(job.guid);
    allJobs.push(job);
  }

  cursor = data.nextCursor;
  if (!cursor) break;

  await new Promise(resolve => setTimeout(resolve, 1200));
}

const output = {
  source: "Himalayas",
  sourceUrl: "https://himalayas.app",
  fetchedAt: new Date().toISOString(),
  totalJobs: allJobs.length,
  jobs: allJobs
};

fs.writeFileSync(
  "jobs.json",
  JSON.stringify(output, null, 2)
);

console.log(`Successfully saved ${allJobs.length} jobs.`);
