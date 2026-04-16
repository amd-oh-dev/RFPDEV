/**
 * State Portals Batch C — 16 states: OH, OK, OR, PA, RI, SC, SD, TN, TX, UT, VT, VA, WA, WV, WI, WY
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

// ── Ohio — OAKS eProcure ──────────────────────────────────────────────────
async function ohio() {
  try {
    const r=await get("https://procure.ohio.gov/proc/viewOpenOpportunities.do");
    const $=cheerio.load(r.data);
    return parseRows($,"table.dataTable tbody tr, table tbody tr","Ohio","https://procure.ohio.gov",{t:1,a:2,n:0,d:4});
  } catch(e){console.error("OH:",e.message);return[];}
}

// ── Oklahoma — OK Bid System ──────────────────────────────────────────────
async function oklahoma() {
  try {
    const r=await get("https://www.ok.gov/dcs/solicitationslist.php");
    const $=cheerio.load(r.data);
    const out=[];
    $("table tbody tr").each((i,el)=>{
      if(i>60) return false;
      const cells=$(el).find("td");
      const title=cells.eq(1).find("a").text().trim()||cells.eq(1).text().trim();
      if(!title||title.length<5) return;
      const href=cells.eq(1).find("a").attr("href")||"";
      const r2=makeRFP("Oklahoma","https://www.ok.gov/dcs",title,cells.eq(2).text(),cells.eq(0).text(),cells.eq(4).text(),href.startsWith("http")?href:`https://www.ok.gov${href}`);
      if(r2) out.push(r2);
    });
    return out;
  } catch(e){console.error("OK:",e.message);return[];}
}

// ── Oregon — Oregon Procurement Info Network ───────────────────────────────
async function oregon() {
  try {
    const r=await get("https://orpin.oregon.gov/open.dll/welcome");
    const $=cheerio.load(r.data);
    return parseRows($,"table tbody tr, .solicitation-row","Oregon","https://orpin.oregon.gov",{t:1,a:2,n:0,d:4});
  } catch(e){console.error("OR:",e.message);return[];}
}

// ── Pennsylvania — eMarketplace ───────────────────────────────────────────
async function pennsylvania() {
  try {
    const r=await get("https://www.emarketplace.state.pa.us/Search.aspx");
    const $=cheerio.load(r.data);
    return parseRows($,"table tbody tr, .search-result","Pennsylvania","https://www.emarketplace.state.pa.us",{t:1,a:2,n:0,d:4});
  } catch(e){console.error("PA:",e.message);return[];}
}

// ── Rhode Island — RI Division of Purchases ───────────────────────────────
async function rhodeIsland() {
  try {
    const r=await get("https://www.ridop.ri.gov/division-of-purchases/solicitations");
    const $=cheerio.load(r.data);
    const out=[];
    $("table tbody tr, .solicitation-item, .views-row").each((i,el)=>{
      if(i>50) return false;
      const row=$(el);
      const title=row.find("a").first().text().trim()||row.find("td:nth-child(2)").text().trim();
      if(!title||title.length<5) return;
      const href=row.find("a").first().attr("href")||"";
      const r2=makeRFP("Rhode Island","https://www.ridop.ri.gov",title,row.find("td:nth-child(3), .agency").text(),"",row.find("td:nth-child(4), .deadline").text(),href.startsWith("http")?href:`https://www.ridop.ri.gov${href}`);
      if(r2) out.push(r2);
    });
    return out;
  } catch(e){console.error("RI:",e.message);return[];}
}

// ── South Carolina — SC Procurement ──────────────────────────────────────
async function southCarolina() {
  try {
    const r=await get("https://procurement.sc.gov/vendor/contract-search/solicitations");
    const $=cheerio.load(r.data);
    const out=[];
    $("table tbody tr, .solicitation-row").each((i,el)=>{
      if(i>60) return false;
      const cells=$(el).find("td");
      const title=cells.eq(1).find("a").text().trim()||cells.eq(1).text().trim();
      if(!title||title.length<5) return;
      const href=cells.eq(1).find("a").attr("href")||"";
      const r2=makeRFP("South Carolina","https://procurement.sc.gov",title,cells.eq(2).text(),cells.eq(0).text(),cells.eq(4).text(),href.startsWith("http")?href:`https://procurement.sc.gov${href}`);
      if(r2) out.push(r2);
    });
    return out;
  } catch(e){console.error("SC:",e.message);return[];}
}

// ── South Dakota — SD Bids ────────────────────────────────────────────────
async function southDakota() {
  try {
    const r=await get("https://bids.sd.gov/");
    const $=cheerio.load(r.data);
    const out=[];
    $("table tbody tr, .bid-row").each((i,el)=>{
      if(i>50) return false;
      const row=$(el);
      const title=row.find("a").first().text().trim()||row.find("td:nth-child(2)").text().trim();
      if(!title||title.length<5) return;
      const href=row.find("a").first().attr("href")||"";
      const r2=makeRFP("South Dakota","https://bids.sd.gov",title,row.find("td:nth-child(3)").text(),row.find("td:nth-child(1)").text(),row.find("td:nth-child(4)").text(),href.startsWith("http")?href:`https://bids.sd.gov${href}`);
      if(r2) out.push(r2);
    });
    return out;
  } catch(e){console.error("SD:",e.message);return[];}
}

// ── Tennessee — Edison (TN) ────────────────────────────────────────────────
async function tennessee() {
  try {
    const r=await get("https://www.tn.gov/generalservices/procurement/central-procurement-office--cpo-/cpo-solicitations.html");
    const $=cheerio.load(r.data);
    const out=[];
    $("table tbody tr, .solicitation-item, .field-items li").each((i,el)=>{
      if(i>60) return false;
      const row=$(el);
      const title=row.find("a").first().text().trim()||row.find("td:nth-child(2)").text().trim();
      if(!title||title.length<5) return;
      const href=row.find("a").first().attr("href")||"";
      const r2=makeRFP("Tennessee","https://www.tn.gov",title,row.find("td:nth-child(3)").text(),row.find("td:nth-child(1)").text(),row.find("td:nth-child(4)").text(),href.startsWith("http")?href:`https://www.tn.gov${href}`);
      if(r2) out.push(r2);
    });
    return out;
  } catch(e){console.error("TN:",e.message);return[];}
}

// ── Texas — ESBD ──────────────────────────────────────────────────────────
async function texas() {
  try {
    const r=await get("https://esbd.hhs.texas.gov/bid_ads/search_results.cfm?cat=all&agencyid=all&view=all&bid_type=all");
    const $=cheerio.load(r.data);
    const out=[];
    $("table#results tbody tr, table.bids tbody tr, table tbody tr").each((i,el)=>{
      if(i>60) return false;
      const cells=$(el).find("td");
      const title=cells.eq(1).find("a").text().trim()||cells.eq(1).text().trim();
      if(!title||title.length<5||/^(title|bid title)$/i.test(title)) return;
      const href=cells.eq(1).find("a").attr("href")||"";
      const r2=makeRFP("Texas","https://esbd.hhs.texas.gov",title,cells.eq(2).text()||cells.eq(3).text(),cells.eq(0).text(),cells.eq(4).text()||cells.eq(5).text(),href.startsWith("http")?href:`https://esbd.hhs.texas.gov${href}`);
      if(r2) out.push(r2);
    });
    return out;
  } catch(e){console.error("TX:",e.message);return[];}
}

// ── Utah — Utah Public Purchase ───────────────────────────────────────────
async function utah() {
  try {
    const r=await get("https://utah.publicpurchase.com/gems/register,bid/bidder/index?bidStatus=1");
    const $=cheerio.load(r.data);
    return parseRows($,"table tbody tr, #tblBids tbody tr","Utah","https://utah.publicpurchase.com",{t:1,a:2,n:0,d:4});
  } catch(e){console.error("UT:",e.message);return[];}
}

// ── Vermont — BidInVT ─────────────────────────────────────────────────────
async function vermont() {
  try {
    const r=await get("https://bidinvt.com/");
    const $=cheerio.load(r.data);
    const out=[];
    $("table tbody tr, .opportunity-item, .bid-row").each((i,el)=>{
      if(i>50) return false;
      const row=$(el);
      const title=row.find("a").first().text().trim()||row.find("td:nth-child(2)").text().trim();
      if(!title||title.length<5) return;
      const href=row.find("a").first().attr("href")||"";
      const r2=makeRFP("Vermont","https://bidinvt.com",title,row.find("td:nth-child(3), .agency").text(),"",row.find("td:nth-child(4), .deadline").text(),href.startsWith("http")?href:`https://bidinvt.com${href}`);
      if(r2) out.push(r2);
    });
    return out;
  } catch(e){console.error("VT:",e.message);return[];}
}

// ── Virginia — eVA ────────────────────────────────────────────────────────
async function virginia() {
  try {
    const r=await get("https://eva.virginia.gov/pages/eva-vendor-solicitation-search.htm");
    const $=cheerio.load(r.data);
    const out=[];
    $("table tbody tr, .solicitation-item").each((i,el)=>{
      if(i>60) return false;
      const cells=$(el).find("td");
      const title=cells.eq(1).find("a").text().trim()||cells.eq(1).text().trim();
      if(!title||title.length<5) return;
      const href=cells.eq(1).find("a").attr("href")||"";
      const r2=makeRFP("Virginia","https://eva.virginia.gov",title,cells.eq(2).text(),cells.eq(0).text(),cells.eq(4).text(),href.startsWith("http")?href:`https://eva.virginia.gov${href}`);
      if(r2) out.push(r2);
    });
    return out;
  } catch(e){console.error("VA:",e.message);return[];}
}

// ── Washington — WA WEBS ──────────────────────────────────────────────────
async function washington() {
  try {
    const r=await get("https://des.wa.gov/services/contracting-purchasing/vendors/open-solicitations");
    const $=cheerio.load(r.data);
    const out=[];
    $("table tbody tr, .solicitation-row, .views-row").each((i,el)=>{
      if(i>60) return false;
      const row=$(el);
      const title=row.find("a").first().text().trim()||row.find("td:nth-child(2)").text().trim();
      if(!title||title.length<5) return;
      const href=row.find("a").first().attr("href")||"";
      const r2=makeRFP("Washington","https://des.wa.gov",title,row.find("td:nth-child(3), .agency").text(),"",row.find("td:nth-child(4), .deadline").text(),href.startsWith("http")?href:`https://des.wa.gov${href}`);
      if(r2) out.push(r2);
    });
    return out;
  } catch(e){console.error("WA:",e.message);return[];}
}

// ── West Virginia — WV Purchasing ─────────────────────────────────────────
async function westVirginia() {
  try {
    const r=await get("https://www.wvoasis.gov/Vendor/SolicitationSearch.aspx");
    const $=cheerio.load(r.data);
    return parseRows($,"table tbody tr, #gvSolicitations tbody tr","West Virginia","https://www.wvoasis.gov",{t:1,a:2,n:0,d:4});
  } catch(e){console.error("WV:",e.message);return[];}
}

// ── Wisconsin — Wisconsin VendorNet ───────────────────────────────────────
async function wisconsin() {
  try {
    const r=await get("https://vendornet.wi.gov/vendornet/do/BidSearch");
    const $=cheerio.load(r.data);
    const out=[];
    $("table tbody tr, .bid-row").each((i,el)=>{
      if(i>60) return false;
      const cells=$(el).find("td");
      const title=cells.eq(1).find("a").text().trim()||cells.eq(1).text().trim();
      if(!title||title.length<5) return;
      const href=cells.eq(1).find("a").attr("href")||"";
      const r2=makeRFP("Wisconsin","https://vendornet.wi.gov",title,cells.eq(2).text(),cells.eq(0).text(),cells.eq(4).text(),href.startsWith("http")?href:`https://vendornet.wi.gov${href}`);
      if(r2) out.push(r2);
    });
    return out;
  } catch(e){console.error("WI:",e.message);return[];}
}

// ── Wyoming — Wyoming Procurement ─────────────────────────────────────────
async function wyoming() {
  try {
    const r=await get("https://ai.wyo.gov/divisions/procurement/bid-process/current-bids");
    const $=cheerio.load(r.data);
    const out=[];
    $("table tbody tr, .bid-item, .field-items li, .views-row").each((i,el)=>{
      if(i>50) return false;
      const row=$(el);
      const title=row.find("a").first().text().trim()||row.find("td:nth-child(2)").text().trim();
      if(!title||title.length<5) return;
      const href=row.find("a").first().attr("href")||"";
      const r2=makeRFP("Wyoming","https://ai.wyo.gov",title,row.find("td:nth-child(3)").text(),"",row.find("td:nth-child(4)").text(),href.startsWith("http")?href:`https://ai.wyo.gov${href}`);
      if(r2) out.push(r2);
    });
    return out;
  } catch(e){console.error("WY:",e.message);return[];}
}

exports.handler = async (event) => {
  if(event.httpMethod==="OPTIONS") return {statusCode:200,headers:CORS,body:""};
  try {
    const [oh,ok,or2,pa,ri,sc,sd,tn,tx,ut,vt,va,wa,wv,wi,wy] = await Promise.all([
      ohio(),oklahoma(),oregon(),pennsylvania(),rhodeIsland(),southCarolina(),
      southDakota(),tennessee(),texas(),utah(),vermont(),virginia(),washington(),westVirginia(),wisconsin(),wyoming()
    ]);
    const results=[...oh,...ok,...or2,...pa,...ri,...sc,...sd,...tn,...tx,...ut,...vt,...va,...wa,...wv,...wi,...wy];
    return {statusCode:200,headers:CORS,body:JSON.stringify({source:"State Portals C",count:results.length,results})};
  } catch(e) {
    return {statusCode:200,headers:CORS,body:JSON.stringify({source:"State Portals C",count:0,results:[],error:e.message})};
  }
};
