/**
 * State Portals Batch A — 17 states: AL, AK, AZ, AR, CA, CO, CT, DE, FL, GA, HI, ID, IL, IN, IA, KS, KY
 */
const axios = require("axios");
const cheerio = require("cheerio");

const CORS = { "Access-Control-Allow-Origin": "*", "Content-Type": "application/json" };
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36", "Accept": "text/html,*/*", "Accept-Language": "en-US,en;q=0.9" };

function safeDate(s = "") {
  if (!s) return "";
  s = s.trim();
  try {
    const m = s.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
    if (m) { const y = m[3].length===2?"20"+m[3]:m[3]; return new Date(`${y}-${m[1].padStart(2,"0")}-${m[2].padStart(2,"0")}`).toISOString().split("T")[0]; }
    const d = new Date(s); return isNaN(d)?"":d.toISOString().split("T")[0];
  } catch { return ""; }
}

function cat(t="") {
  t = t.toLowerCase();
  if (/hvac|mechanical|boiler|plumbing|heating|cooling/.test(t)) return "HVAC & Mechanical";
  if (/construct|paving|road|bridge|concrete|masonry|grading|sewer|asphalt/.test(t)) return "Construction & Engineering";
  if (/software|it |tech|erp|network|cloud|cyber|database|saas/.test(t)) return "IT & Technology";
  if (/janitor|clean|custodial|housekeep|sanit/.test(t)) return "Janitorial & Cleaning";
  if (/security|camera|surveillance|access control|fire alarm/.test(t)) return "Security & Safety";
  if (/architect|design|engineering service|leed/.test(t)) return "Architecture & Design";
  if (/environ|remediat|wastewater|hazardous|asbestos/.test(t)) return "Environmental & Utilities";
  if (/medical|health|clinical|pharma|dental|nursing/.test(t)) return "Healthcare & Medical";
  if (/transit|transport|bus|fleet|vehicle/.test(t)) return "Transportation & Logistics";
  if (/facilit|maintenance|repair|grounds|landscap|roof|paint/.test(t)) return "Facilities & Maintenance";
  if (/consult|audit|planning|survey|legal|financ/.test(t)) return "Professional Services";
  if (/food|cater|cafeteria|vending/.test(t)) return "Food & Catering";
  if (/train|educat|curriculum/.test(t)) return "Education & Training";
  return "Other / General";
}

function makeRFP(state, src, url, title, agency, rfpNum, deadline, fullUrl) {
  if (!title || title.length < 5) return null;
  return {
    id: `state-${state.toLowerCase().replace(/\s+/g,"-")}-${(rfpNum||title).replace(/\W/g,"").slice(0,12)}-${Math.random().toString(36).slice(2,5)}`,
    title: title.trim(), agency: (agency||"").trim(), state,
    source: "State Portal", sourceUrl: src, fullUrl: fullUrl||src,
    rfpNum: (rfpNum||"").trim(), posted: new Date().toISOString().split("T")[0],
    deadline: safeDate(deadline), value: "See listing", valueNum: 0,
    description: `${title.trim()}${agency?` — ${agency.trim()}`:""}. Visit source for full specifications and submission requirements.`,
    tags: [state, "State Portal"], contact: "", category: cat(title),
  };
}

async function get(url, extra={}) {
  return axios.get(url, { headers: {...UA,...(extra.headers||{})}, timeout: extra.timeout||6000, maxRedirects:5 });
}

function parseTable($, rows, state, src, url, cols={title:1,agency:2,rfpNum:0,deadline:4}) {
  const results = [];
  rows.each((i, el) => {
    if (i>60) return false;
    const cells = $(el).find("td");
    if (cells.length < 2) return;
    const titleEl = cells.eq(cols.title);
    const title = titleEl.find("a").text().trim() || titleEl.text().trim();
    if (!title || title.length < 5 || /^(title|description|name)$/i.test(title)) return;
    const href = titleEl.find("a").attr("href") || cells.eq(cols.title).find("a").attr("href") || "";
    const fullUrl = href.startsWith("http") ? href : href ? url.replace(/\/[^\/]*$/,"") + "/" + href.replace(/^\//,"") : url;
    const r = makeRFP(state, src, url,
      title,
      cols.agency >= 0 ? cells.eq(cols.agency).text() : "",
      cols.rfpNum >= 0 ? cells.eq(cols.rfpNum).text() : "",
      cols.deadline >= 0 ? cells.eq(cols.deadline).text() : "",
      fullUrl);
    if (r) results.push(r);
  });
  return results;
}

// ── Alabama — Vendor Gateway ──────────────────────────────────────────────
async function alabama() {
  try {
    const r = await get("https://vendorgateway.state.al.us/gatewayweb/publicSolicitation.do");
    const $ = cheerio.load(r.data);
    return parseTable($, $("table tbody tr"), "Alabama", "https://vendorgateway.state.al.us", "https://vendorgateway.state.al.us/gatewayweb/publicSolicitation.do", {title:1,agency:2,rfpNum:0,deadline:4});
  } catch(e) { console.error("AL:",e.message); return []; }
}

// ── Alaska — AlaskaStar ────────────────────────────────────────────────────
async function alaska() {
  try {
    const r = await get("https://aws.state.ak.us/OnlinePublicNotices/Notices/Search.aspx");
    const $ = cheerio.load(r.data);
    return parseTable($, $("table tbody tr, #gvNotices tbody tr"), "Alaska", "https://aws.state.ak.us", "https://aws.state.ak.us/OnlinePublicNotices/Notices/Search.aspx", {title:1,agency:2,rfpNum:0,deadline:3});
  } catch(e) { console.error("AK:",e.message); return []; }
}

// ── Arizona — ProcureAZ ───────────────────────────────────────────────────
async function arizona() {
  try {
    const r = await get("https://procureaz.az.gov/suppliers/solicitations/open-solicitations");
    const $ = cheerio.load(r.data);
    const results = [];
    $("table tbody tr, .solicitation-item, .opportunity-row").each((i,el) => {
      if(i>50) return false;
      const row = $(el);
      const title = row.find("a").first().text().trim() || row.find("td:nth-child(2)").text().trim();
      const href = row.find("a").first().attr("href")||"";
      const r2 = makeRFP("Arizona","https://procureaz.az.gov","",title,row.find("td:nth-child(3)").text(),row.find("td:nth-child(1)").text(),row.find("td:nth-child(5)").text(),href.startsWith("http")?href:`https://procureaz.az.gov${href}`);
      if(r2) results.push(r2);
    });
    return results;
  } catch(e) { console.error("AZ:",e.message); return []; }
}

// ── Arkansas — ARBid ──────────────────────────────────────────────────────
async function arkansas() {
  try {
    const r = await get("https://www.ark.org/vendor/index.php");
    const $ = cheerio.load(r.data);
    return parseTable($, $("table tbody tr"), "Arkansas", "https://www.ark.org/vendor", "https://www.ark.org/vendor/index.php", {title:1,agency:2,rfpNum:0,deadline:4});
  } catch(e) { console.error("AR:",e.message); return []; }
}

// ── California — Cal eProcure ─────────────────────────────────────────────
async function california() {
  try {
    const r = await get("https://caleprocure.ca.gov/pages/Events-BS3/event-search.aspx");
    const $ = cheerio.load(r.data);
    return parseTable($, $("table tbody tr"), "California", "https://caleprocure.ca.gov", "https://caleprocure.ca.gov/pages/Events-BS3/event-search.aspx", {title:1,agency:2,rfpNum:0,deadline:5});
  } catch(e) { console.error("CA:",e.message); return []; }
}

// ── Colorado — BidNet ─────────────────────────────────────────────────────
async function colorado() {
  try {
    const r = await get("https://www.bidnetdirect.com/colorado");
    const $ = cheerio.load(r.data);
    const results = [];
    $("table tbody tr, .bid-row, .opportunity-item").each((i,el) => {
      if(i>50) return false;
      const row=$(el); const cells=row.find("td");
      const title = cells.eq(1).find("a").text().trim()||cells.eq(1).text().trim()||row.find("a").first().text().trim();
      if(!title||title.length<5) return;
      const href=row.find("a").first().attr("href")||"";
      const r2=makeRFP("Colorado","https://www.bidnetdirect.com/colorado","",title,cells.eq(2).text(),cells.eq(0).text(),cells.eq(4).text(),href.startsWith("http")?href:`https://www.bidnetdirect.com${href}`);
      if(r2) results.push(r2);
    });
    return results;
  } catch(e) { console.error("CO:",e.message); return []; }
}

// ── Connecticut — CT Procurement ──────────────────────────────────────────
async function connecticut() {
  try {
    const r = await get("https://biznet.ct.gov/SCP_Search/Default.aspx?AccLast=2");
    const $ = cheerio.load(r.data);
    return parseTable($, $("table#GridView1 tbody tr, table tbody tr"), "Connecticut", "https://biznet.ct.gov", "https://biznet.ct.gov/SCP_Search/Default.aspx", {title:2,agency:1,rfpNum:0,deadline:4});
  } catch(e) { console.error("CT:",e.message); return []; }
}

// ── Delaware — Bid & RFP Opportunities ────────────────────────────────────
async function delaware() {
  try {
    const r = await get("https://bids.delaware.gov/bso/external/publicBids.sdo");
    const $ = cheerio.load(r.data);
    return parseTable($, $("table tbody tr"), "Delaware", "https://bids.delaware.gov", "https://bids.delaware.gov/bso/external/publicBids.sdo", {title:1,agency:2,rfpNum:0,deadline:4});
  } catch(e) { console.error("DE:",e.message); return []; }
}

// ── Florida — MyFloridaMarketPlace ────────────────────────────────────────
async function florida() {
  try {
    const r = await get("https://vendor.myfloridamarketplace.com/search/bids");
    const $ = cheerio.load(r.data);
    const results = [];
    $("table tbody tr, .bid-result").each((i,el) => {
      if(i>60) return false;
      const row=$(el); const cells=row.find("td");
      const title=cells.eq(1).find("a").text().trim()||cells.eq(1).text().trim()||row.find("a").first().text().trim();
      if(!title||title.length<5) return;
      const href=row.find("a").first().attr("href")||"";
      const r2=makeRFP("Florida","https://vendor.myfloridamarketplace.com","",title,cells.eq(2).text(),cells.eq(0).text(),cells.eq(4).text(),href.startsWith("http")?href:`https://vendor.myfloridamarketplace.com${href}`);
      if(r2) results.push(r2);
    });
    return results;
  } catch(e) { console.error("FL:",e.message); return []; }
}

// ── Georgia — DOAS Procurement ────────────────────────────────────────────
async function georgia() {
  try {
    const r = await get("https://ssl.doas.state.ga.us/PRSapp/PR_Search_Req.jsp");
    const $ = cheerio.load(r.data);
    return parseTable($, $("table tbody tr"), "Georgia", "https://ssl.doas.state.ga.us", "https://ssl.doas.state.ga.us/PRSapp/PR_Search_Req.jsp", {title:1,agency:2,rfpNum:0,deadline:4});
  } catch(e) { console.error("GA:",e.message); return []; }
}

// ── Hawaii — Hawaii eProcurement ──────────────────────────────────────────
async function hawaii() {
  try {
    const r = await get("https://hands.hawaii.gov/hiiPM_Pub/pubmain.aspx");
    const $ = cheerio.load(r.data);
    return parseTable($, $("table tbody tr, #gvSolicitations tbody tr"), "Hawaii", "https://hands.hawaii.gov", "https://hands.hawaii.gov/hiiPM_Pub/pubmain.aspx", {title:1,agency:2,rfpNum:0,deadline:4});
  } catch(e) { console.error("HI:",e.message); return []; }
}

// ── Idaho — Idaho Division of Purchasing ──────────────────────────────────
async function idaho() {
  try {
    const r = await get("https://purchasing.idaho.gov/current-solicitations/");
    const $ = cheerio.load(r.data);
    const results = [];
    $("table tbody tr, .solicitation-entry, article, .entry-content tr").each((i,el) => {
      if(i>50) return false;
      const row=$(el);
      const title=row.find("a").first().text().trim()||row.find("td:nth-child(2)").text().trim();
      if(!title||title.length<5) return;
      const href=row.find("a").first().attr("href")||"";
      const r2=makeRFP("Idaho","https://purchasing.idaho.gov","",title,row.find("td:nth-child(3)").text(),row.find("td:nth-child(1)").text(),row.find("td:nth-child(4)").text(),href.startsWith("http")?href:`https://purchasing.idaho.gov${href}`);
      if(r2) results.push(r2);
    });
    return results;
  } catch(e) { console.error("ID:",e.message); return []; }
}

// ── Illinois — Illinois Procurement Bulletin ──────────────────────────────
async function illinois() {
  try {
    const r = await get("https://www.illinois.gov/government/procure-illinois/Pages/public-notices.aspx");
    const $ = cheerio.load(r.data);
    const results = [];
    $("table tbody tr, .ms-vb2, li.ms-listviewtable").each((i,el) => {
      if(i>50) return false;
      const row=$(el);
      const title=row.find("a").first().text().trim()||row.find("td:nth-child(2)").text().trim();
      if(!title||title.length<5) return;
      const href=row.find("a").first().attr("href")||"";
      const r2=makeRFP("Illinois","https://www.illinois.gov","",title,row.find("td:nth-child(3)").text(),"",row.find("td:nth-child(4)").text(),href.startsWith("http")?href:`https://www.illinois.gov${href}`);
      if(r2) results.push(r2);
    });
    return results;
  } catch(e) { console.error("IL:",e.message); return []; }
}

// ── Indiana — IN Supplier Portal ──────────────────────────────────────────
async function indiana() {
  try {
    const r = await get("https://www.in.gov/idoa/procurement/public-bid-access-system/bid-public-search/");
    const $ = cheerio.load(r.data);
    const results = [];
    $("table tbody tr").each((i,el) => {
      if(i>50) return false;
      const cells=$(el).find("td");
      const title=cells.eq(1).find("a").text().trim()||cells.eq(1).text().trim();
      if(!title||title.length<5) return;
      const href=cells.eq(1).find("a").attr("href")||"";
      const r2=makeRFP("Indiana","https://www.in.gov","",title,cells.eq(2).text(),cells.eq(0).text(),cells.eq(4).text(),href.startsWith("http")?href:`https://www.in.gov${href}`);
      if(r2) results.push(r2);
    });
    return results;
  } catch(e) { console.error("IN:",e.message); return []; }
}

// ── Iowa — Iowa Bid Opportunities ─────────────────────────────────────────
async function iowa() {
  try {
    const r = await get("https://das.iowa.gov/procurement-bidding/vendor-resources/bid-opportunities");
    const $ = cheerio.load(r.data);
    const results = [];
    $("table tbody tr, .view-content .views-row").each((i,el) => {
      if(i>50) return false;
      const row=$(el);
      const title=row.find("a").first().text().trim()||row.find("td:nth-child(2)").text().trim();
      if(!title||title.length<5) return;
      const href=row.find("a").first().attr("href")||"";
      const r2=makeRFP("Iowa","https://das.iowa.gov","",title,row.find("td:nth-child(3), .views-field-field-agency").text(),"",row.find("td:nth-child(4), .views-field-field-due-date").text(),href.startsWith("http")?href:`https://das.iowa.gov${href}`);
      if(r2) results.push(r2);
    });
    return results;
  } catch(e) { console.error("IA:",e.message); return []; }
}

// ── Kansas — KanBid ───────────────────────────────────────────────────────
async function kansas() {
  try {
    const r = await get("https://www.da.ks.gov/purch/Contracts/Default.aspx");
    const $ = cheerio.load(r.data);
    return parseTable($, $("table tbody tr"), "Kansas", "https://www.da.ks.gov", "https://www.da.ks.gov/purch/Contracts/Default.aspx", {title:1,agency:2,rfpNum:0,deadline:4});
  } catch(e) { console.error("KS:",e.message); return []; }
}

// ── Kentucky — eProcurement ───────────────────────────────────────────────
async function kentucky() {
  try {
    const r = await get("https://eprocurement.ky.gov/bso/external/publicBids.sdo");
    const $ = cheerio.load(r.data);
    return parseTable($, $("table tbody tr"), "Kentucky", "https://eprocurement.ky.gov", "https://eprocurement.ky.gov/bso/external/publicBids.sdo", {title:1,agency:2,rfpNum:0,deadline:4});
  } catch(e) { console.error("KY:",e.message); return []; }
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode:200, headers:CORS, body:"" };
  try {
    const [al,ak,az,ar,ca,co,ct,de,fl,ga,hi,id2,il,ind,ia,ks,ky] = await Promise.all([
      alabama(),alaska(),arizona(),arkansas(),california(),colorado(),connecticut(),
      delaware(),florida(),georgia(),hawaii(),idaho(),illinois(),indiana(),iowa(),kansas(),kentucky()
    ]);
    const results = [...al,...ak,...az,...ar,...ca,...co,...ct,...de,...fl,...ga,...hi,...id2,...il,...ind,...ia,...ks,...ky];
    return { statusCode:200, headers:CORS, body:JSON.stringify({ source:"State Portals A", count:results.length, results }) };
  } catch(e) {
    return { statusCode:200, headers:CORS, body:JSON.stringify({ source:"State Portals A", count:0, results:[], error:e.message }) };
  }
};
