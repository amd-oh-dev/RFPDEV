/**
 * State Portals Batch B — 17 states: LA, ME, MD, MA, MI, MN, MS, MO, MT, NE, NV, NH, NJ, NM, NY, NC, ND
 */
const axios = require("axios");
const cheerio = require("cheerio");

const CORS = { "Access-Control-Allow-Origin": "*", "Content-Type": "application/json" };
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36", "Accept": "text/html,*/*", "Accept-Language": "en-US,en;q=0.9" };

function safeDate(s="") {
  if(!s) return ""; s=s.trim();
  try {
    const m=s.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
    if(m){const y=m[3].length===2?"20"+m[3]:m[3];return new Date(`${y}-${m[1].padStart(2,"0")}-${m[2].padStart(2,"0")}`).toISOString().split("T")[0];}
    const d=new Date(s);return isNaN(d)?"":d.toISOString().split("T")[0];
  } catch{return "";}
}

function cat(t="") {
  t=t.toLowerCase();
  if(/hvac|mechanical|boiler|plumbing|heating|cooling/.test(t)) return "HVAC & Mechanical";
  if(/construct|paving|road|bridge|concrete|masonry|grading|sewer|asphalt/.test(t)) return "Construction & Engineering";
  if(/software|it |tech|erp|network|cloud|cyber|database|saas/.test(t)) return "IT & Technology";
  if(/janitor|clean|custodial|housekeep|sanit/.test(t)) return "Janitorial & Cleaning";
  if(/security|camera|surveillance|access control|fire alarm/.test(t)) return "Security & Safety";
  if(/architect|design|engineering service|leed/.test(t)) return "Architecture & Design";
  if(/environ|remediat|wastewater|hazardous|asbestos/.test(t)) return "Environmental & Utilities";
  if(/medical|health|clinical|pharma|dental|nursing/.test(t)) return "Healthcare & Medical";
  if(/transit|transport|bus|fleet|vehicle/.test(t)) return "Transportation & Logistics";
  if(/facilit|maintenance|repair|grounds|landscap|roof|paint/.test(t)) return "Facilities & Maintenance";
  if(/consult|audit|planning|survey|legal|financ/.test(t)) return "Professional Services";
  if(/food|cater|cafeteria|vending/.test(t)) return "Food & Catering";
  if(/train|educat|curriculum/.test(t)) return "Education & Training";
  return "Other / General";
}

function makeRFP(state,src,title,agency,rfpNum,deadline,fullUrl) {
  if(!title||title.length<5) return null;
  return {
    id:`state-${state.toLowerCase().replace(/\s+/g,"-")}-${(rfpNum||title).replace(/\W/g,"").slice(0,10)}-${Math.random().toString(36).slice(2,5)}`,
    title:title.trim(),agency:(agency||"").trim(),state,
    source:"State Portal",sourceUrl:src,fullUrl:fullUrl||src,
    rfpNum:(rfpNum||"").trim(),posted:new Date().toISOString().split("T")[0],
    deadline:safeDate(deadline),value:"See listing",valueNum:0,
    description:`${title.trim()}${agency?` — ${agency.trim()}`:""}. Visit source for full specifications.`,
    tags:[state,"State Portal"],contact:"",category:cat(title),
  };
}

async function get(url,opts={}) { return axios.get(url,{headers:{...UA,...(opts.headers||{})},timeout:opts.timeout||6000,maxRedirects:5}); }

function parseRows($,sel,state,src,cols={t:1,a:2,n:0,d:4}) {
  const out=[];
  $(sel).each((i,el)=>{
    if(i>60) return false;
    const cells=$(el).find("td"); if(cells.length<2) return;
    const titleEl=cells.eq(cols.t);
    const title=titleEl.find("a").text().trim()||titleEl.text().trim();
    if(!title||title.length<5||/^(title|name|desc)$/i.test(title)) return;
    const href=titleEl.find("a").attr("href")||"";
    const full=href.startsWith("http")?href:href?`${src.replace(/\/$/,"")}/${href.replace(/^\//,"")}`:"";
    const r=makeRFP(state,src,title,cols.a>=0?cells.eq(cols.a).text():"",cols.n>=0?cells.eq(cols.n).text():"",cols.d>=0?cells.eq(cols.d).text():"",full||src);
    if(r) out.push(r);
  });
  return out;
}

// ── Louisiana — LaPAC ─────────────────────────────────────────────────────
async function louisiana() {
  try {
    const r=await get("https://wwwcfprd.doa.louisiana.gov/osp/lapac/pubmain.cfm");
    const $=cheerio.load(r.data);
    return parseRows($,"table tbody tr","Louisiana","https://wwwcfprd.doa.louisiana.gov/osp/lapac/pubmain.cfm",{t:1,a:2,n:0,d:4});
  } catch(e){console.error("LA:",e.message);return[];}
}

// ── Maine — Maine Bids ────────────────────────────────────────────────────
async function maine() {
  try {
    const r=await get("https://www.maine.gov/purchases/bids/index.shtml");
    const $=cheerio.load(r.data);
    const out=[];
    $("table tbody tr, .bid-item, li a").each((i,el)=>{
      if(i>50) return false;
      const row=$(el);
      const title=row.find("a").text().trim()||row.text().trim();
      if(!title||title.length<5) return;
      const href=row.find("a").attr("href")||row.attr("href")||"";
      const r2=makeRFP("Maine","https://www.maine.gov/purchases/bids",title,"","","",href.startsWith("http")?href:`https://www.maine.gov${href}`);
      if(r2) out.push(r2);
    });
    return out;
  } catch(e){console.error("ME:",e.message);return[];}
}

// ── Maryland — eMMA ───────────────────────────────────────────────────────
async function maryland() {
  try {
    const r=await get("https://emma.maryland.gov/page.aspx/en/byr/resultlist_s?AllSolicitations=1");
    const $=cheerio.load(r.data);
    return parseRows($,"table tbody tr, #tblResults tbody tr","Maryland","https://emma.maryland.gov",{t:1,a:2,n:0,d:4});
  } catch(e){console.error("MD:",e.message);return[];}
}

// ── Massachusetts — COMMBUYS ──────────────────────────────────────────────
async function massachusetts() {
  try {
    const r=await get("https://www.commbuys.com/bso/external/publicBids.sdo");
    const $=cheerio.load(r.data);
    return parseRows($,"table tbody tr","Massachusetts","https://www.commbuys.com",{t:1,a:2,n:0,d:4});
  } catch(e){console.error("MA:",e.message);return[];}
}

// ── Michigan — SIGMA ──────────────────────────────────────────────────────
async function michigan() {
  try {
    const r=await get("https://sigma.michigan.gov/webapp/PRDVSS2X1/AltSelfService");
    const $=cheerio.load(r.data);
    const out=[];
    $("table tbody tr, .result-row").each((i,el)=>{
      if(i>60) return false;
      const row=$(el); const cells=row.find("td");
      const title=cells.eq(1).find("a").text().trim()||cells.eq(1).text().trim();
      if(!title||title.length<5) return;
      const href=cells.eq(1).find("a").attr("href")||"";
      const r2=makeRFP("Michigan","https://sigma.michigan.gov",title,cells.eq(2).text(),cells.eq(0).text(),cells.eq(4).text(),href.startsWith("http")?href:`https://sigma.michigan.gov${href}`);
      if(r2) out.push(r2);
    });
    return out;
  } catch(e){console.error("MI:",e.message);return[];}
}

// ── Minnesota — Supplier Portal ───────────────────────────────────────────
async function minnesota() {
  try {
    const r=await get("https://supplier.mn.gov/psp/fmssupap/SUPPLIER/ERP/h/?tab=DEFAULT");
    const $=cheerio.load(r.data);
    return parseRows($,"table tbody tr","Minnesota","https://supplier.mn.gov",{t:1,a:2,n:0,d:4});
  } catch(e){console.error("MN:",e.message);return[];}
}

// ── Mississippi — MAGIC ───────────────────────────────────────────────────
async function mississippi() {
  try {
    const r=await get("https://www.ms.gov/dfa/contract_bid_search/Contract/ActiveBids");
    const $=cheerio.load(r.data);
    const out=[];
    $("table tbody tr, .bid-result").each((i,el)=>{
      if(i>50) return false;
      const row=$(el); const cells=row.find("td");
      const title=cells.eq(1).find("a").text().trim()||cells.eq(1).text().trim();
      if(!title||title.length<5) return;
      const href=cells.eq(1).find("a").attr("href")||"";
      const r2=makeRFP("Mississippi","https://www.ms.gov",title,cells.eq(2).text(),cells.eq(0).text(),cells.eq(4).text(),href.startsWith("http")?href:`https://www.ms.gov${href}`);
      if(r2) out.push(r2);
    });
    return out;
  } catch(e){console.error("MS:",e.message);return[];}
}

// ── Missouri — MissouriBUYS ───────────────────────────────────────────────
async function missouri() {
  try {
    const r=await get("https://missouribuys.mo.gov/bso/external/publicBids.sdo");
    const $=cheerio.load(r.data);
    return parseRows($,"table tbody tr","Missouri","https://missouribuys.mo.gov",{t:1,a:2,n:0,d:4});
  } catch(e){console.error("MO:",e.message);return[];}
}

// ── Montana — MT Procurement ──────────────────────────────────────────────
async function montana() {
  try {
    const r=await get("https://procurement.mt.gov/Businesses/Vendor-Information/Current-Solicitations");
    const $=cheerio.load(r.data);
    const out=[];
    $("table tbody tr, .solicitation-item, .field-items li").each((i,el)=>{
      if(i>50) return false;
      const row=$(el);
      const title=row.find("a").first().text().trim()||row.find("td:nth-child(2)").text().trim();
      if(!title||title.length<5) return;
      const href=row.find("a").first().attr("href")||"";
      const r2=makeRFP("Montana","https://procurement.mt.gov",title,row.find("td:nth-child(3)").text(),"",row.find("td:nth-child(4)").text(),href.startsWith("http")?href:`https://procurement.mt.gov${href}`);
      if(r2) out.push(r2);
    });
    return out;
  } catch(e){console.error("MT:",e.message);return[];}
}

// ── Nebraska — Nebraska Bidding ───────────────────────────────────────────
async function nebraska() {
  try {
    const r=await get("https://das.nebraska.gov/materiel/purchasing/current_bids.html");
    const $=cheerio.load(r.data);
    const out=[];
    $("table tbody tr, .bid-entry").each((i,el)=>{
      if(i>50) return false;
      const row=$(el);
      const title=row.find("a").first().text().trim()||row.find("td:nth-child(2)").text().trim();
      if(!title||title.length<5) return;
      const href=row.find("a").first().attr("href")||"";
      const r2=makeRFP("Nebraska","https://das.nebraska.gov",title,row.find("td:nth-child(3)").text(),row.find("td:nth-child(1)").text(),row.find("td:nth-child(4)").text(),href.startsWith("http")?href:`https://das.nebraska.gov${href}`);
      if(r2) out.push(r2);
    });
    return out;
  } catch(e){console.error("NE:",e.message);return[];}
}

// ── Nevada — NevadaEPro ───────────────────────────────────────────────────
async function nevada() {
  try {
    const r=await get("https://epro.nv.gov/PublicOpportunity/PublicOpportunities");
    const $=cheerio.load(r.data);
    return parseRows($,"table tbody tr, #tblOpportunities tbody tr","Nevada","https://epro.nv.gov",{t:1,a:2,n:0,d:4});
  } catch(e){console.error("NV:",e.message);return[];}
}

// ── New Hampshire — Vendor Self Service ───────────────────────────────────
async function newHampshire() {
  try {
    const r=await get("https://das.nh.gov/purchasing/DoingBusinessWithState/bids.aspx");
    const $=cheerio.load(r.data);
    const out=[];
    $("table tbody tr").each((i,el)=>{
      if(i>50) return false;
      const cells=$(el).find("td");
      const title=cells.eq(1).find("a").text().trim()||cells.eq(1).text().trim();
      if(!title||title.length<5) return;
      const href=cells.eq(1).find("a").attr("href")||"";
      const r2=makeRFP("New Hampshire","https://das.nh.gov",title,cells.eq(2).text(),cells.eq(0).text(),cells.eq(3).text(),href.startsWith("http")?href:`https://das.nh.gov${href}`);
      if(r2) out.push(r2);
    });
    return out;
  } catch(e){console.error("NH:",e.message);return[];}
}

// ── New Jersey — NJSTART ──────────────────────────────────────────────────
async function newJersey() {
  try {
    const r=await get("https://www.njstart.gov/bso/external/publicBids.sdo");
    const $=cheerio.load(r.data);
    return parseRows($,"table tbody tr","New Jersey","https://www.njstart.gov",{t:1,a:2,n:0,d:4});
  } catch(e){console.error("NJ:",e.message);return[];}
}

// ── New Mexico — NM Procurement ───────────────────────────────────────────
async function newMexico() {
  try {
    const r=await get("https://bids.sciquest.com/apps/Router/PublicEvent?CustomerOrg=StateOfNewMexico");
    const $=cheerio.load(r.data);
    return parseRows($,"table tbody tr, .event-row","New Mexico","https://bids.sciquest.com",{t:1,a:2,n:0,d:4});
  } catch(e){console.error("NM:",e.message);return[];}
}

// ── New York — NY Contract Reporter ──────────────────────────────────────
async function newYork() {
  try {
    const r=await get("https://www.ogs.ny.gov/procurement/priorContractNotices.asp");
    const $=cheerio.load(r.data);
    return parseRows($,"table tbody tr","New York","https://www.ogs.ny.gov",{t:1,a:2,n:0,d:4});
  } catch(e){console.error("NY:",e.message);return[];}
}

// ── North Carolina — NC eProcurement ─────────────────────────────────────
async function northCarolina() {
  try {
    const r=await get("https://vendor.ncgov.com/vendor/public/solicitations");
    const $=cheerio.load(r.data);
    const out=[];
    $("table tbody tr, .solicitation-row, .result-item").each((i,el)=>{
      if(i>60) return false;
      const row=$(el); const cells=row.find("td");
      const title=cells.eq(1).find("a").text().trim()||cells.eq(1).text().trim()||row.find("a").first().text().trim();
      if(!title||title.length<5) return;
      const href=row.find("a").first().attr("href")||"";
      const r2=makeRFP("North Carolina","https://vendor.ncgov.com",title,cells.eq(2).text(),cells.eq(0).text(),cells.eq(4).text(),href.startsWith("http")?href:`https://vendor.ncgov.com${href}`);
      if(r2) out.push(r2);
    });
    return out;
  } catch(e){console.error("NC:",e.message);return[];}
}

// ── North Dakota — ND Procurement ────────────────────────────────────────
async function northDakota() {
  try {
    const r=await get("https://www.nd.gov/omb/public/vendor-information/bids-rfps");
    const $=cheerio.load(r.data);
    const out=[];
    $("table tbody tr, .bid-item, .views-row").each((i,el)=>{
      if(i>50) return false;
      const row=$(el);
      const title=row.find("a").first().text().trim()||row.find("td:nth-child(2)").text().trim();
      if(!title||title.length<5) return;
      const href=row.find("a").first().attr("href")||"";
      const r2=makeRFP("North Dakota","https://www.nd.gov",title,row.find("td:nth-child(3), .views-field-field-agency").text(),"",row.find("td:nth-child(4), .views-field-field-closing-date").text(),href.startsWith("http")?href:`https://www.nd.gov${href}`);
      if(r2) out.push(r2);
    });
    return out;
  } catch(e){console.error("ND:",e.message);return[];}
}

exports.handler = async (event) => {
  if(event.httpMethod==="OPTIONS") return {statusCode:200,headers:CORS,body:""};
  try {
    const [la,me,md,ma,mi,mn,ms,mo,mt,ne,nv,nh,nj,nm,ny,nc,nd] = await Promise.all([
      louisiana(),maine(),maryland(),massachusetts(),michigan(),minnesota(),mississippi(),
      missouri(),montana(),nebraska(),nevada(),newHampshire(),newJersey(),newMexico(),newYork(),northCarolina(),northDakota()
    ]);
    const results=[...la,...me,...md,...ma,...mi,...mn,...ms,...mo,...mt,...ne,...nv,...nh,...nj,...nm,...ny,...nc,...nd];
    return {statusCode:200,headers:CORS,body:JSON.stringify({source:"State Portals B",count:results.length,results})};
  } catch(e) {
    return {statusCode:200,headers:CORS,body:JSON.stringify({source:"State Portals B",count:0,results:[],error:e.message})};
  }
};
