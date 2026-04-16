/**
 * DemandStar Scraper
 * Hits DemandStar's public solicitation search API.
 * Also tries their RSS feed as fallback.
 */

const axios = require("axios");

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Content-Type": "application/json",
};

const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36",
  "Accept": "application/json, text/html, */*",
  "Accept-Language": "en-US,en;q=0.9",
  "Referer": "https://network.demandstar.com/solicitations/search",
  "Origin": "https://network.demandstar.com",
};

const STATE_NAMES = {
  AL:"Alabama",AK:"Alaska",AZ:"Arizona",AR:"Arkansas",CA:"California",CO:"Colorado",
  CT:"Connecticut",DE:"Delaware",FL:"Florida",GA:"Georgia",HI:"Hawaii",ID:"Idaho",
  IL:"Illinois",IN:"Indiana",IA:"Iowa",KS:"Kansas",KY:"Kentucky",LA:"Louisiana",
  ME:"Maine",MD:"Maryland",MA:"Massachusetts",MI:"Michigan",MN:"Minnesota",MS:"Mississippi",
  MO:"Missouri",MT:"Montana",NE:"Nebraska",NV:"Nevada",NH:"New Hampshire",NJ:"New Jersey",
  NM:"New Mexico",NY:"New York",NC:"North Carolina",ND:"North Dakota",OH:"Ohio",
  OK:"Oklahoma",OR:"Oregon",PA:"Pennsylvania",RI:"Rhode Island",SC:"South Carolina",
  SD:"South Dakota",TN:"Tennessee",TX:"Texas",UT:"Utah",VT:"Vermont",VA:"Virginia",
  WA:"Washington",WV:"West Virginia",WI:"Wisconsin",WY:"Wyoming",
};

function expandState(code = "") {
  return STATE_NAMES[code.toUpperCase()] || code;
}

function safeDate(val) {
  if (!val) return "";
  try { return new Date(val).toISOString().split("T")[0]; } catch { return ""; }
}

function mapCat(raw = "", title = "") {
  const text = (raw + " " + title).toLowerCase();
  if (/construct|paving|road|bridge|concrete|masonry/.test(text)) return "Construction & Engineering";
  if (/hvac|mechanical|boiler|plumbing|heating|cooling/.test(text)) return "HVAC & Mechanical";
  if (/software|it |tech|erp|network|cloud|cyber/.test(text)) return "IT & Technology";
  if (/janitor|clean|custodial/.test(text)) return "Janitorial & Cleaning";
  if (/security|camera|surveillance|access control/.test(text)) return "Security & Safety";
  if (/architect|design|engineer/.test(text)) return "Architecture & Design";
  if (/environ|remediat|wastewater/.test(text)) return "Environmental & Utilities";
  if (/medical|health|clinical|pharma/.test(text)) return "Healthcare & Medical";
  if (/transit|transport|bus|fleet/.test(text)) return "Transportation & Logistics";
  if (/facilit|maintenance|repair|grounds/.test(text)) return "Facilities & Maintenance";
  if (/consult|audit|planning|survey|legal|financ/.test(text)) return "Professional Services";
  if (raw) return raw;
  return "Other / General";
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: CORS, body: "" };

  const results = [];
  const errors = [];

  // Try multiple DemandStar API endpoints
  const endpoints = [
    {
      url: "https://network.demandstar.com/api/solicitations/search",
      method: "POST",
      data: {
        query: "",
        filters: { status: ["Active"] },
        sort: { field: "postedDate", direction: "desc" },
        pagination: { page: 1, pageSize: 100 },
      },
    },
    {
      url: "https://api.demandstar.com/solicitations?status=active&limit=100&sort=postedDate:desc",
      method: "GET",
    },
    {
      url: "https://network.demandstar.com/api/v1/solicitations?active=true&pageSize=100",
      method: "GET",
    },
  ];

  for (const ep of endpoints) {
    if (results.length > 0) break;
    try {
      const res = ep.method === "POST"
        ? await axios.post(ep.url, ep.data, { headers: { ...HEADERS, "Content-Type": "application/json" }, timeout: 8000 })
        : await axios.get(ep.url, { headers: HEADERS, timeout: 8000 });

      const items = res.data?.results
        || res.data?.solicitations
        || res.data?.data
        || res.data?.items
        || (Array.isArray(res.data) ? res.data : []);

      for (const item of items) {
        const title = item.title || item.name || item.solicitationTitle || "";
        if (!title) continue;

        const valueNum = parseFloat(item.estimatedValue || item.value || item.amount || 0) || 0;
        const stateRaw = item.state || item.agencyState || item.stateCode || "";

        results.push({
          id: `ds-${item.id || item.solicitationId || item.opportunityId || Math.random().toString(36).slice(2)}`,
          title: title.trim(),
          agency: (item.agencyName || item.organization || item.buyerOrganization || "").trim(),
          state: expandState(stateRaw) || stateRaw || "",
          source: "DemandStar",
          sourceUrl: "https://network.demandstar.com/solicitations/search",
          fullUrl: item.url || item.link || item.detailUrl
            || `https://network.demandstar.com/solicitation/${item.id || item.solicitationId}`,
          rfpNum: item.solicitationNumber || item.rfpNumber || item.bidNumber || String(item.id || ""),
          posted: safeDate(item.postedDate || item.publishedDate || item.createdDate),
          deadline: safeDate(item.dueDate || item.responseDeadline || item.closingDate || item.expirationDate),
          value: valueNum > 0 ? `$${valueNum.toLocaleString()}` : "See listing",
          valueNum,
          description: (item.description || item.summary || item.synopsis || "").slice(0, 600),
          tags: [item.category, item.subCategory, item.commodity, stateRaw].filter(Boolean),
          contact: item.contactEmail || item.buyerEmail || item.contactInfo?.email || "",
          naicsCode: item.naicsCode || "",
          setAside: item.setAside || "",
          category: mapCat(item.category || item.commodity || "", title),
        });
      }
    } catch (err) {
      errors.push(`${ep.url}: ${err.message}`);
    }
  }

  // Fallback: scrape their public search page HTML
  if (results.length === 0) {
    try {
      const cheerio = require("cheerio");
      const res = await axios.get(
        "https://network.demandstar.com/solicitations/search",
        { headers: { ...HEADERS, Accept: "text/html" }, timeout: 8000 }
      );
      const $ = cheerio.load(res.data);

      // DemandStar is a React SPA — grab any JSON embedded in script tags
      $("script").each((_, el) => {
        const content = $(el).html() || "";
        const match = content.match(/"solicitations"\s*:\s*(\[[\s\S]{10,5000}?\])/);
        if (match) {
          try {
            const items = JSON.parse(match[1]);
            items.forEach(item => {
              const title = item.title || item.name || "";
              if (!title) return;
              results.push({
                id: `ds-html-${item.id || Math.random().toString(36).slice(2)}`,
                title: title.trim(),
                agency: item.agencyName || "",
                state: expandState(item.state || "") || "",
                source: "DemandStar",
                sourceUrl: "https://network.demandstar.com/solicitations/search",
                fullUrl: `https://network.demandstar.com/solicitation/${item.id}`,
                rfpNum: item.solicitationNumber || "",
                posted: safeDate(item.postedDate),
                deadline: safeDate(item.dueDate || item.closingDate),
                value: "See listing",
                valueNum: 0,
                description: (item.description || title).slice(0, 500),
                tags: [item.category, item.state].filter(Boolean),
                contact: "",
                category: mapCat(item.category || "", title),
              });
            });
          } catch (_) {}
        }
      });
    } catch (err) {
      errors.push(`HTML fallback: ${err.message}`);
    }
  }

  return {
    statusCode: 200,
    headers: CORS,
    body: JSON.stringify({
      source: "DemandStar",
      count: results.length,
      results,
      errors: errors.length ? errors : undefined,
    }),
  };
};
