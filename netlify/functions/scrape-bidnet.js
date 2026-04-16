/**
 * BidNet Direct Scraper
 * Covers all 50 states by hitting BidNet's public solicitations search.
 * Split into batches A/B/C via ?batch= param so we stay under 10s timeout.
 * Frontend calls /scrape-bidnet?batch=A, ?batch=B, ?batch=C in parallel.
 */

const axios = require("axios");
const cheerio = require("cheerio");

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Content-Type": "application/json",
};

const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  "Accept-Encoding": "gzip, deflate, br",
  "Connection": "keep-alive",
};

// All BidNet state portal slugs
const ALL_STATES = [
  { state: "Alabama",        slug: "alabama" },
  { state: "Alaska",         slug: "alaska" },
  { state: "Arizona",        slug: "arizona" },
  { state: "Arkansas",       slug: "arkansas" },
  { state: "California",     slug: "california" },
  { state: "Colorado",       slug: "colorado" },
  { state: "Connecticut",    slug: "connecticut" },
  { state: "Florida",        slug: "florida" },
  { state: "Georgia",        slug: "georgia" },
  { state: "Idaho",          slug: "idaho" },
  { state: "Illinois",       slug: "illinois" },
  { state: "Indiana",        slug: "indiana" },
  { state: "Iowa",           slug: "iowa" },
  { state: "Kansas",         slug: "kansas" },
  { state: "Kentucky",       slug: "kentucky" },
  { state: "Louisiana",      slug: "louisiana" },
  { state: "Maine",          slug: "maine" },
  { state: "Maryland",       slug: "maryland" },
  { state: "Massachusetts",  slug: "massachusetts" },
  { state: "Michigan",       slug: "michigan" },
  { state: "Minnesota",      slug: "minnesota" },
  { state: "Mississippi",    slug: "mississippi" },
  { state: "Missouri",       slug: "missouri" },
  { state: "Montana",        slug: "montana" },
  { state: "Nebraska",       slug: "nebraska" },
  { state: "Nevada",         slug: "nevada" },
  { state: "New Hampshire",  slug: "new-hampshire" },
  { state: "New Jersey",     slug: "new-jersey" },
  { state: "New Mexico",     slug: "new-mexico" },
  { state: "New York",       slug: "new-york" },
  { state: "North Carolina", slug: "north-carolina" },
  { state: "North Dakota",   slug: "north-dakota" },
  { state: "Ohio",           slug: "ohio" },
  { state: "Oklahoma",       slug: "oklahoma" },
  { state: "Oregon",         slug: "oregon" },
  { state: "Pennsylvania",   slug: "pennsylvania" },
  { state: "Rhode Island",   slug: "rhode-island" },
  { state: "South Carolina", slug: "south-carolina" },
  { state: "South Dakota",   slug: "south-dakota" },
  { state: "Tennessee",      slug: "tennessee" },
  { state: "Texas",          slug: "texas" },
  { state: "Utah",           slug: "utah" },
  { state: "Vermont",        slug: "vermont" },
  { state: "Virginia",       slug: "virginia" },
  { state: "Washington",     slug: "washington" },
  { state: "West Virginia",  slug: "west-virginia" },
  { state: "Wisconsin",      slug: "wisconsin" },
  { state: "Wyoming",        slug: "wyoming" },
];

// Split into 3 batches of ~16 states each
const BATCHES = {
  A: ALL_STATES.slice(0, 16),
  B: ALL_STATES.slice(16, 32),
  C: ALL_STATES.slice(32),
};

function parseDate(str = "") {
  if (!str) return "";
  str = str.trim();
  try {
    // Handle MM/DD/YYYY
    const m = str.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
    if (m) return new Date(`${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[1].padStart(2,"0")}-${m[2].padStart(2,"0")}`).toISOString().split("T")[0];
    const d = new Date(str);
    return isNaN(d) ? "" : d.toISOString().split("T")[0];
  } catch { return ""; }
}

function inferCat(title = "") {
  const t = title.toLowerCase();
  if (/hvac|mechanical|boiler|chiller|plumbing|heating|cooling/.test(t)) return "HVAC & Mechanical";
  if (/construct|paving|road|bridge|concrete|masonry|grading|sewer|water main/.test(t)) return "Construction & Engineering";
  if (/software|it |tech|erp|network|cloud|cyber|database|saas/.test(t)) return "IT & Technology";
  if (/janitor|clean|custodial|housekeep|sanit/.test(t)) return "Janitorial & Cleaning";
  if (/security|camera|surveillance|access control|fire alarm/.test(t)) return "Security & Safety";
  if (/architect|design|engineer|leed/.test(t)) return "Architecture & Design";
  if (/environ|remediat|wastewater|hazardous/.test(t)) return "Environmental & Utilities";
  if (/medical|health|clinical|pharma|dental/.test(t)) return "Healthcare & Medical";
  if (/transit|transport|bus|fleet|vehicle/.test(t)) return "Transportation & Logistics";
  if (/facilit|maintenance|repair|grounds|landscap|roof|paint/.test(t)) return "Facilities & Maintenance";
  if (/consult|audit|planning|survey|legal|financ/.test(t)) return "Professional Services";
  if (/food|cater|cafeteria|vending/.test(t)) return "Food & Catering";
  if (/train|educat|curriculum/.test(t)) return "Education & Training";
  return "Other / General";
}

async function scrapePortal({ state, slug }) {
  const results = [];
  const baseUrl = `https://www.bidnetdirect.com/${slug}`;

  try {
    const res = await axios.get(baseUrl, {
      headers: HEADERS,
      timeout: 7000,
      maxRedirects: 3,
    });

    const $ = cheerio.load(res.data);

    // BidNet renders bids in multiple possible layouts — try all selectors
    const rows = $([
      ".bid-row",
      ".opportunity-item",
      ".solicitation-row",
      "table.bids-list tbody tr",
      "table.opportunities tbody tr",
      "#bid-results tr",
      ".search-results .result-item",
      "tbody tr",
    ].join(", "));

    rows.each((i, el) => {
      if (i > 40) return false;
      const row = $(el);

      // Try multiple title selectors
      const title = (
        row.find("a.bid-title, a.title, .bid-name a, td.title a, td:nth-child(2) a").first().text()
        || row.find("a").first().text()
        || row.find("td:nth-child(2)").text()
      ).trim();

      if (!title || title.length < 6 || /^(title|name|description|bid #)/i.test(title)) return;

      const agency = row.find(".agency-name, .organization, td.agency, td:nth-child(3)").text().trim()
        || row.find("td:nth-child(4)").text().trim();

      const deadlineRaw = row.find(".due-date, .deadline, .close-date, td.deadline, td:nth-child(5), td:nth-child(6)").text().trim()
        || row.find("td").last().text().trim();

      const rfpNum = row.find(".bid-number, .solicitation-num, td:nth-child(1)").text().trim();

      const href = row.find("a").first().attr("href") || "";
      const fullUrl = href.startsWith("http") ? href
        : href.startsWith("/") ? `https://www.bidnetdirect.com${href}`
        : baseUrl;

      results.push({
        id: `bidnet-${slug}-${rfpNum.replace(/\W/g,"") || i}`,
        title,
        agency: agency || `${state} Government`,
        state,
        source: "BidNet Direct",
        sourceUrl: baseUrl,
        fullUrl,
        rfpNum: rfpNum || "",
        posted: new Date().toISOString().split("T")[0],
        deadline: parseDate(deadlineRaw),
        value: "See listing",
        valueNum: 0,
        description: `${title}${agency ? ` — posted by ${agency}` : ""}. Click View RFP for full details, specifications, and submission requirements.`,
        tags: [state, "BidNet Direct", "Local/State Government"].filter(Boolean),
        contact: "",
        category: inferCat(title),
      });
    });

    // If table parsing got nothing, try JSON endpoint BidNet sometimes exposes
    if (results.length === 0) {
      const jsonUrl = `https://www.bidnetdirect.com/bids/json?state=${slug}&page=1&rows=30`;
      try {
        const jr = await axios.get(jsonUrl, { headers: { ...HEADERS, Accept: "application/json" }, timeout: 5000 });
        const bids = jr.data?.bids || jr.data?.results || jr.data?.data || [];
        bids.forEach((b, idx) => {
          const t = b.title || b.name || b.bidTitle || "";
          if (!t) return;
          results.push({
            id: `bidnet-json-${slug}-${b.id || idx}`,
            title: t,
            agency: b.agency || b.organization || b.agencyName || `${state} Government`,
            state,
            source: "BidNet Direct",
            sourceUrl: baseUrl,
            fullUrl: b.url || b.link || b.detailUrl || baseUrl,
            rfpNum: b.bidNumber || b.number || b.solicitationNumber || "",
            posted: b.postedDate ? new Date(b.postedDate).toISOString().split("T")[0] : new Date().toISOString().split("T")[0],
            deadline: b.dueDate ? new Date(b.dueDate).toISOString().split("T")[0] : "",
            value: b.estimatedValue || b.value || "See listing",
            valueNum: parseFloat(b.estimatedValue || b.value) || 0,
            description: (b.description || b.summary || t).slice(0, 500),
            tags: [state, "BidNet Direct"].filter(Boolean),
            contact: b.contactEmail || "",
            category: inferCat(t),
          });
        });
      } catch (_) {}
    }
  } catch (err) {
    console.error(`BidNet ${state}:`, err.message);
  }

  return results;
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: CORS, body: "" };

  const batch = (event.queryStringParameters?.batch || "A").toUpperCase();
  const portals = BATCHES[batch] || BATCHES.A;

  try {
    // Run 4 at a time to balance speed vs timeout
    const results = [];
    const chunkSize = 4;
    for (let i = 0; i < portals.length; i += chunkSize) {
      const chunk = portals.slice(i, i + chunkSize);
      const batchResults = await Promise.all(chunk.map(scrapePortal));
      batchResults.forEach(r => results.push(...r));
    }

    return {
      statusCode: 200,
      headers: CORS,
      body: JSON.stringify({ source: `BidNet Direct (Batch ${batch})`, count: results.length, results }),
    };
  } catch (err) {
    return {
      statusCode: 200,
      headers: CORS,
      body: JSON.stringify({ source: `BidNet Direct (Batch ${batch})`, count: 0, results: [], error: err.message }),
    };
  }
};
