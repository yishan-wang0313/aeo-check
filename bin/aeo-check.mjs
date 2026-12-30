#!/usr/bin/env node

const AI_BOTS = [
  { bot: "OAI-SearchBot", role: "ChatGPT Search", critical: true },
  { bot: "PerplexityBot", role: "Perplexity Search", critical: true },
  { bot: "ChatGPT-User", role: "ChatGPT Live Browse", critical: true },
  { bot: "ClaudeBot", role: "Claude Search", critical: false },
  { bot: "Google-Extended", role: "Gemini Grounding", critical: false },
  { bot: "GPTBot", role: "OpenAI Training", critical: false },
  { bot: "Applebot-Extended", role: "Apple Intelligence", critical: false },
  { bot: "CCBot", role: "Common Crawl", critical: false },
];

const UA = "Mozilla/5.0 (compatible; aeo-check/0.1; +https://aeogauge.com)";

const c = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  cyan: "\x1b[36m",
};

function parseArgs(argv) {
  const args = argv.slice(2);
  let target = "";
  let json = false;
  let minScore = 0;

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--json") json = true;
    else if (a === "--min-score" && args[i + 1]) {
      minScore = Number(args[++i]) || 0;
    } else if (a === "-h" || a === "--help") {
      console.log(`Usage: npx github:yishan-wang0313/aeo-check <domain> [--json] [--min-score 75]`);
      process.exit(0);
    } else if (!a.startsWith("-") && !target) {
      target = a;
    }
  }
  return { target, json, minScore };
}

function checkRobotsForBot(robotsTxt, botName) {
  if (!robotsTxt) return "implicit";
  const lines = robotsTxt.split(/\r?\n/);
  let matchingSpecific = false;
  let matchingWildcard = false;
  let specificDecision = null;
  let wildcardDecision = null;

  for (const raw of lines) {
    const line = raw.split("#")[0].trim();
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const field = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();

    if (field === "user-agent") {
      const ua = val.toLowerCase();
      matchingSpecific = ua === botName.toLowerCase();
      matchingWildcard = ua === "*";
    } else if (field === "disallow" || field === "allow") {
      if (val === "" && field === "disallow") {
        if (matchingSpecific) specificDecision = "allowed";
        if (matchingWildcard && !wildcardDecision) wildcardDecision = "allowed";
      } else if (val === "/" || val === "/*") {
        const d = field === "disallow" ? "blocked" : "allowed";
        if (matchingSpecific) specificDecision = d;
        if (matchingWildcard) wildcardDecision = d;
      }
    }
  }
  return specificDecision || wildcardDecision || "implicit";
}

function extractJsonLdTypes(html) {
  const types = new Set();
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  let blocks = 0;
  while ((m = re.exec(html)) !== null) {
    blocks++;
    try {
      const parsed = JSON.parse(m[1].trim());
      const visit = (node) => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) return node.forEach(visit);
        if (node["@type"]) {
          const t = node["@type"];
          (Array.isArray(t) ? t : [t]).forEach((x) => types.add(String(x)));
        }
        for (const v of Object.values(node)) visit(v);
      };
      visit(parsed);
    } catch {
      // ignore malformed block
    }
  }
  return { blocks, types: Array.from(types) };
}

async function safeGet(url) {
  try {
    const t0 = Date.now();
    const res = await fetch(url, {
      headers: { "User-Agent": UA },
      redirect: "follow",
      signal: AbortSignal.timeout(9000),
    });
    const body = await res.text();
    return {
      ok: res.ok,
      status: res.status,
      contentType: (res.headers.get("content-type") || "").toLowerCase(),
      body,
      ms: Date.now() - t0,
    };
  } catch {
    return { ok: false, status: 0, contentType: "", body: "", ms: 0 };
  }
}

const { target, json, minScore } = parseArgs(process.argv);
if (!target) {
  console.error(`Usage: aeo-check <domain> [--json] [--min-score 75]`);
  process.exit(1);
}

const cleanHost = target.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
const base = `https://${cleanHost}`;

const [home, robots, llms, llmsFull, sitemap] = await Promise.all([
  safeGet(base),
  safeGet(`${base}/robots.txt`),
  safeGet(`${base}/llms.txt`),
  safeGet(`${base}/llms-full.txt`),
  safeGet(`${base}/sitemap.xml`),
]);

if (!home.status) {
  console.error(`Could not reach ${base}`);
  process.exit(1);
}

const robotsBody = robots.ok && !robots.contentType.includes("text/html") ? robots.body : "";
const botResults = AI_BOTS.map((b) => ({
  ...b,
  status: checkRobotsForBot(robotsBody, b.bot),
}));

const llmsLooksHtml =
  llms.contentType.includes("text/html") ||
  llms.body.trim().slice(0, 200).toLowerCase().includes("<!doctype html") ||
  llms.body.trim().slice(0, 200).toLowerCase().includes("<html");
const llmsValid = llms.ok && !llmsLooksHtml && llms.body.trim().length > 40;
const spaTrap = llms.status === 200 && llmsLooksHtml;
const llmsFullValid =
  llmsFull.ok &&
  !llmsFull.contentType.includes("text/html") &&
  !llmsFull.body.trim().slice(0, 120).toLowerCase().includes("<html") &&
  llmsFull.body.trim().length > 80;

const schema = extractJsonLdTypes(home.body);
const hasSitemap = sitemap.ok && sitemap.body.includes("<urlset") || sitemap.body.includes("<sitemapindex") || robotsBody.toLowerCase().includes("sitemap:");
const visibleText = home.body
  .replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<style[\s\S]*?<\/style>/gi, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/\s+/g, " ")
  .trim();
const wordCount = visibleText ? visibleText.split(" ").length : 0;

// Compute 0-100 score across 4 pillars (25 each)
const blockedCritical = botResults.filter((b) => b.critical && b.status === "blocked").length;
const blockedOther = botResults.filter((b) => !b.critical && b.status === "blocked").length;
const crawlerScore = Math.max(0, 25 - blockedCritical * 10 - blockedOther * 3);

let discoveryScore = 0;
if (llmsValid) discoveryScore += 18;
if (llmsFullValid) discoveryScore += 3;
if (hasSitemap) discoveryScore += 4;

const lowerTypes = schema.types.map((t) => t.toLowerCase());
let schemaScore = schema.types.length > 0 ? 10 : 0;
if (lowerTypes.includes("organization") || lowerTypes.includes("website")) schemaScore += 5;
if (lowerTypes.includes("softwareapplication") || lowerTypes.includes("product")) schemaScore += 5;
if (lowerTypes.includes("faqpage")) schemaScore += 5;
schemaScore = Math.min(25, schemaScore);

let contentScore = wordCount >= 180 ? 18 : wordCount >= 60 ? 10 : 4;
if (/<title>[^<]{10,}<\/title>/i.test(home.body)) contentScore += 4;
if (/meta[^>]+name=["']description["']/i.test(home.body)) contentScore += 3;
contentScore = Math.min(25, contentScore);

const totalScore = crawlerScore + discoveryScore + schemaScore + contentScore;
const grade =
  totalScore >= 92 ? "A+" : totalScore >= 82 ? "A" : totalScore >= 70 ? "B" : totalScore >= 55 ? "C" : totalScore >= 40 ? "D" : "F";

const payload = {
  domain: cleanHost,
  score: totalScore,
  grade,
  ttfbMs: home.ms,
  llmsTxt: { valid: llmsValid, spaHtml200Trap: spaTrap, llmsFull: llmsFullValid },
  sitemap: hasSitemap,
  jsonLdTypes: schema.types,
  wordCount,
  crawlers: botResults,
  reportUrl: `https://aeogauge.com/?url=${encodeURIComponent(cleanHost)}`,
};

if (json) {
  console.log(JSON.stringify(payload, null, 2));
} else {
  const scoreColor = totalScore >= 82 ? c.green : totalScore >= 60 ? c.yellow : c.red;
  console.log(`\n${c.bold}AEO Readiness Check:${c.reset} ${cleanHost}  ${scoreColor}${c.bold}${totalScore}/100 (${grade})${c.reset} ${c.dim}(${home.ms}ms)${c.reset}`);
  console.log(`${c.dim}------------------------------------------------------------${c.reset}`);
  console.log(`  /llms.txt       : ${llmsValid ? `${c.green}valid markdown${c.reset}` : spaTrap ? `${c.red}fake HTTP 200 (returns HTML shell)${c.reset}` : `${c.yellow}missing${c.reset}`}${llmsFullValid ? ` ${c.green}(+ /llms-full.txt)${c.reset}` : ""}`);
  console.log(`  /sitemap.xml    : ${hasSitemap ? `${c.green}found${c.reset}` : `${c.yellow}not detected${c.reset}`}`);
  console.log(`  JSON-LD entities: ${schema.types.length ? `${c.cyan}${schema.types.slice(0, 6).join(", ")}${c.reset}` : `${c.red}none on homepage${c.reset}`}`);
  console.log(`  SSR word count  : ${wordCount < 80 ? `${c.red}${wordCount} words (client-JS shell risk)${c.reset}` : `${wordCount} words`}`);
  console.log(`\n${c.bold}AI Crawlers (/robots.txt):${c.reset}`);
  for (const b of botResults) {
    const tag =
      b.status === "blocked"
        ? `${c.red}BLOCKED${c.reset}`
        : b.status === "allowed"
        ? `${c.green}ALLOW  ${c.reset}`
        : `${c.dim}OPEN   ${c.reset}`;
    console.log(`  ${tag}  ${b.bot.padEnd(19)} ${c.dim}${b.role}${c.reset}`);
  }
  console.log(`${c.dim}------------------------------------------------------------${c.reset}`);
  console.log(`Generate /llms.txt & JSON-LD fixes + test live ChatGPT/Perplexity citations:`);
  console.log(`${c.cyan}https://aeogauge.com/?url=${encodeURIComponent(cleanHost)}${c.reset}\n`);
}

if (minScore > 0 && totalScore < minScore) {
  process.exit(2);
}
