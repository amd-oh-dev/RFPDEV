/**
 * SAM.gov Scraper
 * Uses the public Opportunities API v2.
 * Works WITHOUT an API key (returns up to 1000 results/day).
 * Set SAM_API_KEY env var in Netlify to unlock higher limits.
 *
 * API docs: https://open.gsa.gov/api/get-opportunities-public-api/
 */

const axios = require("axios");

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Content-Type": "application/json",
};

const NAICS_CATS = {
  "11": "Agriculture & Forestry",
  "21": "Mining & Resources",
  "22": "Environmental & Utilities",
  "23": "Construction & Engineering",
  "31": "Manufacturing",
  "32": "Manufacturing",
  "33": "Manufacturing",
  "42": "Transportation & Logistics",
  "44": "Retail & Supplies",
  "45": "Retail & Supplies",
  "48": "Transportation & Logistics",
  "49": "Transportation & Logistics",
  "51": "IT & Technology",
  "52": "Financial & Consulting",
  "53": "Facilities & Maintenance",
  "54": "Professional Services",
  "55": "Professional Services",
  "56": "Facilities & Maintenance",
  "61": "Education & Training",
  "62": "Healthcare & Medical",
  "71": "Other / General",
  "72": "Food & Catering",
  "81": "Facilities & Maintenance",
  "92": "Other / General",
};

const KW_CATS = [
  { cat: "Construction & Engineering",  kw: ["construction","paving","roadway","bridge","grading","excavat","concrete","masonry","structural","utility install","water main","sewer","culvert"] },
  { cat: "IT & Technology",             kw: ["software","it service","technology","erp","saas","helpdesk","cybersecurity","network","cloud","database","web develop","application","system integr"] },
  { cat: "HVAC & Mechanical",           kw: ["hvac","mechanical","boiler","chiller","heating","cooling","ventilation","plumbing","refriger"] },
  { cat: "Architecture & Design",       kw: ["architect","ae service","structural engineer","civil engineer","leed","design service","blueprint","master plan"] },
  { cat: "Environmental & Utilities",   kw: ["environmental","remediat","brownfield","wastewater","stormwater","hazardous","asbestos","lead abate","air quality"] },
  { cat: "Security & Safety",           kw: ["security","camera","cctv","surveillance","access control","fire alarm","fire suppression","safety"] },
  { cat: "Janitorial & Cleaning",       kw: ["janitor","cleaning","custodial","housekeeping","sanitation","pressure wash"] },
  { cat: "Healthcare & Medical",        kw: ["medical","healthcare","clinical","pharmacy","dental","nursing","laboratory","diagnostic"] },
  { cat: "Transportation & Logistics",  kw: ["transportation","transit","bus","fleet","vehicle","logistics","trucking","freight","aviation"] },
  { cat: "Professional Services",       kw: ["consulting","management","audit","assessment","feasibility","planning","survey","legal","financial","accounting","actuarial"] },
  { cat: "Facilities & Maintenance",    kw: ["facilities","maintenance","repair","grounds","landscaping","elevator","painting","roofing","flooring","carpentry"] },
  { cat: "Marketing & Communications",  kw: ["marketing","communications","media","advertising","public relation","branding","graphic design","video","photography"] },
  { cat: "Education & Training",        kw: ["training","education","curriculum","instruction","e-learning","tutoring","workforce development"] },
  { cat: "Food & Catering",             kw: ["food","catering","cafeteria","meals","nutrition","vending","food service"] },
];

function classifyRFP(naics = "", title = "", desc = "") {
  const fromNaics = NAICS_CATS[String(naics).slice(0, 2)];
  if (fromNaics && fromNaics !== "Other / General") return fromNaics;
  const text = (title + " " + desc).toLowerCase();
  for (const { cat, kw } of KW_CATS) {
    if (kw.some(k => text.includes(k))) return cat;
  }
  return fromNaics || "Other / General";
}

function safeDate(val) {
  if (!val) return "";
  try { return new Date(val).toISOString().split("T")[0]; } catch { return ""; }
}

function stateCode(opp) {
  const s = opp.placeOfPerformance?.state?.code
    || opp.placeOfPerformance?.state?.name
    || "";
  // Convert 2-letter codes to full names
  const MAP = {
    AL:"Alabama",AK:"Alaska",AZ:"Arizona",AR:"Arkansas",CA:"California",CO:"Colorado",
    CT:"Connecticut",DE:"Delaware",FL:"Florida",GA:"Georgia",HI:"Hawaii",ID:"Idaho",
    IL:"Illinois",IN:"Indiana",IA:"Iowa",KS:"Kansas",KY:"Kentucky",LA:"Louisiana",
    ME:"Maine",MD:"Maryland",MA:"Massachusetts",MI:"Michigan",MN:"Minnesota",MS:"Mississippi",
    MO:"Missouri",MT:"Montana",NE:"Nebraska",NV:"Nevada",NH:"New Hampshire",NJ:"New Jersey",
    NM:"New Mexico",NY:"New York",NC:"North Carolina",ND:"North Dakota",OH:"Ohio",
    OK:"Oklahoma",OR:"Oregon",PA:"Pennsylvania",RI:"Rhode Island",SC:"South Carolina",
    SD:"South Dakota",TN:"Tennessee",TX:"Texas",UT:"Utah",VT:"Vermont",VA:"Virginia",
    WA:"Washington",WV:"West Virginia",WI:"Wisconsin",WY:"Wyoming",DC:"Federal",
  };
  return MAP[s] || (s.length > 2 ? s : "Federal");
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: CORS, body: "" };

  const allResults = [];
  const errors = [];

  // SAM.gov requires an API key for the v2 API.
  // Without one, we use their public search page data via a workaround.
  const apiKey = process.env.SAM_API_KEY || "";

  const today = new Date();
  const postedFrom = new Date(today - 45 * 86400000).toISOString().split("T")[0].replace(/-/g, "/");
  const postedTo = today.toISOString().split("T")[0].replace(/-/g, "/");

  // Try the v2 API (works with API key, sometimes without for small result sets)
  try {
    const params = {
      limit: 250,
      offset: 0,
      postedFrom,
      postedTo,
      ptype: "o,k,r,s,g",  // presolicitation, combined, sources sought, special, sale of surplus
      active: "Yes",
    };
    if (apiKey) params.api_key = apiKey;

    const res = await axios.get("https://api.sam.gov/prod/opportunities/v2/search", {
      params,
      timeout: 8500,
      headers: { "Accept": "application/json" },
    });

    const opps = res.data?.opportunitiesData || [];

    for (const opp of opps) {
      const valueNum = parseFloat(
        opp.award?.amount || opp.baseAndAllOptionsValue || opp.baseAndExercisedOptionsValue || 0
      ) || 0;
      const deadline = safeDate(opp.responseDeadLine || opp.archiveDate);
      const posted = safeDate(opp.postedDate);

      allResults.push({
        id: `sam-${opp.noticeId}`,
        title: (opp.title || "").trim(),
        agency: (opp.fullParentPathName || opp.organizationName || "Federal Agency").trim(),
        state: stateCode(opp),
        source: "SAM.gov (Federal)",
        sourceUrl: "https://sam.gov/search/?index=opp&sort=-modifiedDate&sfm%5Bstatus%5D%5Bis_active%5D=true",
        fullUrl: `https://sam.gov/opp/${opp.noticeId}/view`,
        rfpNum: opp.solicitationNumber || opp.noticeId || "",
        posted,
        deadline,
        value: valueNum > 0 ? `$${valueNum.toLocaleString()}` : "See listing",
        valueNum,
        description: (opp.description || opp.typeOfSetAsideDescription || "").slice(0, 600),
        tags: [opp.naicsCode, opp.typeOfSetAsideDescription, opp.classificationCode].filter(Boolean),
        contact: opp.pointOfContact?.[0]?.email || opp.pointOfContact?.[0]?.phone || "",
        naicsCode: opp.naicsCode || "",
        setAside: opp.typeOfSetAsideDescription || "",
        category: classifyRFP(opp.naicsCode, opp.title, opp.description),
      });
    }
  } catch (err) {
    errors.push(`SAM v2 API: ${err.message}`);

    // Fallback: use SAM.gov's public JSON search endpoint (no key needed, different format)
    try {
      const fallbackRes = await axios.get(
        "https://sam.gov/api/prod/sgs/v1/search/?indexName=opp&q=&page=0&pageSize=100&sortField=modifiedDate&sortDirection=DESC&facets=false&dateField=postedDate&inactive=false",
        { timeout: 8000, headers: { "Accept": "application/json", "User-Agent": "Mozilla/5.0" } }
      );

      const hits = fallbackRes.data?._embedded?.results || fallbackRes.data?.opportunityList || [];
      for (const h of hits) {
        allResults.push({
          id: `sam-fb-${h.noticeId || h.opportunityId || Math.random().toString(36).slice(2)}`,
          title: (h.title || h.opportunityTitle || "").trim(),
          agency: (h.organizationName || h.departmentName || "Federal Agency").trim(),
          state: h.placeOfPerformanceState || "Federal",
          source: "SAM.gov (Federal)",
          sourceUrl: "https://sam.gov/search/?index=opp",
          fullUrl: h.noticeId ? `https://sam.gov/opp/${h.noticeId}/view` : "https://sam.gov",
          rfpNum: h.solicitationNumber || h.noticeId || "",
          posted: safeDate(h.postedDate || h.publishDate),
          deadline: safeDate(h.responseDeadLine || h.archiveDate),
          value: "See listing",
          valueNum: 0,
          description: (h.description || h.synopsis || "").slice(0, 600),
          tags: [h.naicsCode, h.setAside].filter(Boolean),
          contact: h.contactEmail || "",
          naicsCode: h.naicsCode || "",
          setAside: h.setAside || "",
          category: classifyRFP(h.naicsCode, h.title, h.description),
        });
      }
    } catch (err2) {
      errors.push(`SAM fallback: ${err2.message}`);
    }
  }

  return {
    statusCode: 200,
    headers: CORS,
    body: JSON.stringify({
      source: "SAM.gov (Federal)",
      count: allResults.length,
      results: allResults,
      errors: errors.length ? errors : undefined,
      note: !apiKey ? "Add SAM_API_KEY env var to Netlify for full access (free at api.sam.gov)" : undefined,
    }),
  };
};
