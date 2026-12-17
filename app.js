(() => {
"use strict";
const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => [...root.querySelectorAll(s)];
const state = { jobs: [], filtered: [], page: 1, pageSize: 9, country: "Worldwide", type: "all", category: "all", search: "", sort: "newest" };
const countries = ["Worldwide","Pakistan","United States","United Kingdom","Canada","India","United Arab Emirates","Australia","Germany","France","Philippines","Bangladesh","Nigeria","South Africa","Singapore","Brazil","Mexico","Kenya","Indonesia","Malaysia","New Zealand"];
const safe = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const text = v => String(v ?? "").replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim();
const number = v => Number.isFinite(Number(v)) ? Number(v) : null;
function salary(job) {
  const min=number(job.minSalary), max=number(job.maxSalary);
  if (min===null && max===null) return "Salary not listed";
  const currency=job.currency || "USD";
  const period=job.salaryPeriod ? " / "+job.salaryPeriod : "";
  const fmt=n=>new Intl.NumberFormat("en-US",{maximumFractionDigits:0}).format(n);
  if(min!==null && max!==null) return `${currency} ${fmt(min)}${min!==max?"–"+fmt(max):""}${period}`;
  return `${currency} ${fmt(min ?? max)}${period}`;
}
function locations(job) {
  const arr=Array.isArray(job.locationRestrictions)?job.locationRestrictions:[];
  return arr.length ? arr.join(", ") : "Worldwide";
}
function countryEligible(job, country) {
  if(country==="Worldwide") return true;
  const restrictions=Array.isArray(job.locationRestrictions)?job.locationRestrictions:[];
  if(!restrictions.length) return true;
  return restrictions.some(x => String(x).toLowerCase()===country.toLowerCase() || String(x).toLowerCase()==="worldwide" || String(x).toLowerCase()==="anywhere");
}
function typeOf(job) { return String(job.employmentType || "Other").toLowerCase().replace(/[-_]/g," "); }
function categoryMatches(job) {
  const seniority=(Array.isArray(job.seniority)?job.seniority.join(" "):String(job.seniority||"")).toLowerCase();
  const type=typeOf(job);
  if(state.category==="entry") return /entry|junior|graduate|intern|associate/.test(seniority+" "+job.title);
  if(state.category==="experienced") return /senior|lead|manager|director|mid.level|principal/.test(seniority+" "+job.title);
  if(state.category==="internship") return /intern/.test(type+" "+seniority+" "+job.title);
  if(state.category==="freelance") return /freelance|contract/.test(type);
  return true;
}
function typeMatches(job) { return state.type==="all" || typeOf(job).includes(state.type); }
function isExpired(job) {
  const expiry=Number(job.expiryDate);
  return Number.isFinite(expiry) && expiry>0 && expiry*1000<Date.now();
}
function dateLabel(job) {
  const stamp=Number(job.pubDate);
  if(!stamp) return "Recently listed";
  const d=new Date(stamp*1000);
  return Number.isNaN(d.getTime())?"Recently listed":d.toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"});
}
function matchesSearch(job) {
  if(!state.search) return true;
  const hay=[job.title,job.companyName,job.excerpt,job.description,job.parentCategories,job.categories].flat().join(" ").toLowerCase();
  return hay.includes(state.search);
}
function sortJobs(list) {
  if(state.sort==="salary") return list.sort((a,b)=>(number(b.maxSalary)||number(b.minSalary)||0)-(number(a.maxSalary)||number(a.minSalary)||0));
  if(state.sort==="company") return list.sort((a,b)=>String(a.companyName||"").localeCompare(String(b.companyName||"")));
  return list.sort((a,b)=>(Number(b.pubDate)||0)-(Number(a.pubDate)||0));
}
function applyFilters() {
  state.filtered=sortJobs(state.jobs.filter(j=>!isExpired(j) && countryEligible(j,state.country) && typeMatches(j) && categoryMatches(j) && matchesSearch(j)));
  state.page=1; render();
}
function jobCard(job,index) {
  const logo=job.companyLogo && /^https?:\/\//i.test(job.companyLogo) ? `<img src="${safe(job.companyLogo)}" alt="" loading="lazy" onerror="this.parentElement.textContent='${safe((job.companyName||"C").slice(0,1).toUpperCase())}'">` : safe((job.companyName||"C").slice(0,1).toUpperCase());
  const tags=[job.employmentType, ...(Array.isArray(job.seniority)?job.seniority.slice(0,1):[])].filter(Boolean);
  const loc=locations(job);
  return `<article class="job-card">
    <div class="card-top"><div class="company-logo">${logo}</div><span class="date">${safe(dateLabel(job))}</span></div>
    <h3>${safe(job.title||"Remote opportunity")}</h3><p class="company">${safe(job.companyName||"Company")}</p>
    <div class="job-tags">${tags.map(t=>`<span>${safe(t)}</span>`).join("")}<span>${safe(loc.length>42?loc.slice(0,39)+"…":loc)}</span></div>
    <div class="card-bottom"><span class="salary">${safe(salary(job))}</span><button class="details-btn" data-job-index="${index}">View details ↗</button></div>
  </article>`;
}
function render() {
  const grid=$("#jobGrid"), count=$("#jobsCount"), empty=$("#emptyState"), status=$("#jobsStatus");
  count.textContent=state.filtered.length.toLocaleString();
  const pages=Math.max(1,Math.ceil(state.filtered.length/state.pageSize));
  if(state.page>pages) state.page=pages;
  const from=(state.page-1)*state.pageSize;
  const pageJobs=state.filtered.slice(from,from+state.pageSize);
  grid.innerHTML=pageJobs.map((job,i)=>jobCard(job,from+i)).join("");
  empty.hidden=state.filtered.length!==0;
  grid.hidden=state.filtered.length===0;
  status.textContent=state.jobs.length ? `Showing ${state.filtered.length.toLocaleString()} matching roles from ${state.jobs.length.toLocaleString()} listings.` : "No job listings are available right now.";
  renderPagination(pages);
}
function renderPagination(pages) {
  const el=$("#pagination");
  if(state.filtered.length<=state.pageSize){el.innerHTML="";return;}
  el.innerHTML=`<button ${state.page===1?"disabled":""} data-page="${state.page-1}">← Previous</button><span>Page ${state.page} of ${pages}</span><button ${state.page===pages?"disabled":""} data-page="${state.page+1}">Next →</button>`;
}
function openJob(index) {
  const job=state.filtered[index];
  if(!job)return;
  const content=$("#modalContent");
  const restrictions=Array.isArray(job.locationRestrictions)&&job.locationRestrictions.length?job.locationRestrictions.join(", "):"No country restriction listed";
  const seniority=Array.isArray(job.seniority)?job.seniority.join(", "):(job.seniority||"Not specified");
  const desc=job.description ? job.description : (job.excerpt||"No full description supplied.");
  const safeDesc=desc.replace(/<script[\s\S]*?<\/script>/gi,"").replace(/\son\w+\s*=\s*"[^"]*"/gi,"");
  const link=job.applicationLink && /^https?:\/\//i.test(job.applicationLink) ? job.applicationLink : "";
  content.innerHTML=`<div class="modal-eyebrow">WORKVIQUE OPPORTUNITY</div><h2 id="modalTitle">${safe(job.title||"Remote opportunity")}</h2><div class="modal-company">${safe(job.companyName||"Company")} · ${safe(dateLabel(job))}</div>
   <div class="detail-pills"><span>${safe(job.employmentType||"Type not listed")}</span><span>${safe(seniority)}</span></div>
   <div class="detail-salary">${safe(salary(job))}</div>
   <div class="detail-block"><h3>Eligible locations</h3><p>${safe(restrictions)}</p></div>
   <div class="detail-block"><h3>About this role</h3><div class="job-description">${safeDesc}</div></div>
   ${link?`<a class="btn primary apply-now" href="${safe(link)}" target="_blank" rel="noopener noreferrer">Apply on employer website ↗</a>`:`<p class="no-link">An application link was not provided for this listing.</p>`}
   <p class="modal-note">Please confirm the latest details and your eligibility on the employer’s website before applying.</p>`;
  $("#jobModal").classList.add("open"); $("#jobModal").setAttribute("aria-hidden","false"); document.body.classList.add("modal-open");
}
function closeModal(){ $("#jobModal").classList.remove("open"); $("#jobModal").setAttribute("aria-hidden","true"); document.body.classList.remove("modal-open"); }
function resetFilters() {
  state.country="Worldwide";state.type="all";state.category="all";state.search="";state.sort="newest";
  $("#countrySelect").value="Worldwide";$("#typeSelect").value="all";$("#sortSelect").value="newest";$("#searchInput").value="";
  $$(".chip").forEach(b=>b.classList.toggle("active",b.dataset.filter==="all"));
  applyFilters();
}
function setupEvents() {
  $("#searchInput").addEventListener("input",e=>{state.search=e.target.value.trim().toLowerCase();applyFilters();});
  $("#countrySelect").addEventListener("change",e=>{state.country=e.target.value;applyFilters();});
  $("#typeSelect").addEventListener("change",e=>{state.type=e.target.value;applyFilters();});
  $("#sortSelect").addEventListener("change",e=>{state.sort=e.target.value;applyFilters();});
  $("#quickFilters").addEventListener("click",e=>{const b=e.target.closest("[data-filter]");if(!b)return;state.category=b.dataset.filter;$$(".chip").forEach(x=>x.classList.toggle("active",x===b));applyFilters();});
  $("#resetFilters").addEventListener("click",resetFilters);$("#emptyReset").addEventListener("click",resetFilters);
  $("#jobGrid").addEventListener("click",e=>{const b=e.target.closest("[data-job-index]");if(b)openJob(Number(b.dataset.jobIndex));});
  $("#pagination").addEventListener("click",e=>{const b=e.target.closest("[data-page]");if(!b||b.disabled)return;state.page=Number(b.dataset.page);render();$("#jobs").scrollIntoView({behavior:"smooth"});});
  $("#modalClose").addEventListener("click",closeModal);$("#jobModal").addEventListener("click",e=>{if(e.target.matches("[data-close-modal]"))closeModal();});
  document.addEventListener("keydown",e=>{if(e.key==="Escape")closeModal();});
  $("#menuToggle").addEventListener("click",()=>{const nav=$("#mainNav"),open=nav.classList.toggle("open");$("#menuToggle").setAttribute("aria-expanded",String(open));});
  $$("#mainNav a").forEach(a=>a.addEventListener("click",()=>{$("#mainNav").classList.remove("open");$("#menuToggle").setAttribute("aria-expanded","false");}));
  $("#cvFile").addEventListener("change",e=>{
    const file=e.target.files?.[0];if(!file)return;
    const allowed=/\.(pdf|doc|docx|txt)$/i.test(file.name);
    $("#fileResult").textContent=allowed?`${file.name} · ${(file.size/1024).toFixed(1)} KB · Selected on this device only`:"Please choose a PDF, DOC, DOCX or TXT file.";
    $("#cvTips").innerHTML=allowed?["Keep your CV to 1–2 pages where possible.","Put your most relevant experience near the top.","Match skills and keywords to each job description.","Include a professional email and portfolio link."].map(x=>`<li>${x}</li>`).join(""):"<li>Select a supported CV file to continue.</li>";
  });
  const responses={
    start:"Start with entry-level, trainee and junior roles. Build a one-page CV around practical projects, transferable skills and any measurable results. Use the Entry level filter above to explore suitable listings.",
    change:"Choose 2–3 target job titles, identify the skills they share, then update your CV with examples that prove those skills. Search by the target role and review the requirements before applying.",
    freelance:"Prepare a small portfolio with 2–3 examples, define one clear service and set a realistic rate. Use the Freelance filter above and check each listing’s contract terms."
  };
  $$(".interest-options button").forEach(b=>b.addEventListener("click",()=>{$$(".interest-options button").forEach(x=>x.classList.toggle("selected",x===b));$("#guideResponse").textContent=responses[b.dataset.interest];}));
}
async function loadJobs() {
  try {
    const response=await fetch("./jobs.json?refresh="+Date.now(),{cache:"no-store"});
    if(!response.ok)throw new Error("Could not load jobs.json ("+response.status+").");
    const data=await response.json();
    state.jobs=Array.isArray(data)?data:(Array.isArray(data.jobs)?data.jobs:[]);
    if(!state.jobs.length)throw new Error("The jobs feed is currently empty.");
    applyFilters();
  } catch(err) {
    console.error(err);
    $("#jobsStatus").textContent="We couldn’t load the job feed. Please refresh the page in a moment.";
    $("#jobGrid").innerHTML='<div class="loading error"><h3>Jobs are temporarily unavailable</h3><p>The automatic job feed may be updating. Please try again shortly.</p><button class="btn secondary" id="retryJobs">Try again</button></div>';
    $("#retryJobs")?.addEventListener("click",loadJobs);
    $("#jobsCount").textContent="0";
  }
}
document.addEventListener("DOMContentLoaded",()=>{
  $("#year").textContent=new Date().getFullYear();
  setupEvents();
  loadJobs();
});
})();
