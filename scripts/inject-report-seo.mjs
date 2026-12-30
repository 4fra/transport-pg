import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const REPORTS_DIR = path.join(ROOT, "public/reports");
const LOCK_PATH = path.join(ROOT, "content/lock.json");
const BASE_URL = "https://transport.404fra.pl";
const OG_IMAGE = `${BASE_URL}/og-default.png`;
const MARKER_START = "<!-- transport-pg-seo:v1 -->";
const MARKER_END = "<!-- /transport-pg-seo:v1 -->";

function walkHtml(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkHtml(abs));
    else if (entry.name.endsWith(".html")) out.push(abs);
  }
  return out.sort();
}

function escAttr(s) {
  return String(s || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function stripTags(s) {
  return String(s || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

const files = walkHtml(REPORTS_DIR);
const lock = fs.existsSync(LOCK_PATH) ? JSON.parse(fs.readFileSync(LOCK_PATH, "utf8")) : null;
let updated = 0;
let lockUpdated = 0;

for (const abs of files) {
  const relPosix = path.relative(ROOT, abs).split(path.sep).join("/");
  const webPath = "/" + path.relative(path.join(ROOT, "public"), abs).split(path.sep).join("/");
  const canonical = `${BASE_URL}${webPath}`;
  let html = fs.readFileSync(abs, "utf8").replace(/\r\n/g, "\n");

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const rawTitle = stripTags(titleMatch ? titleMatch[1] : path.basename(abs, ".html"));
  const cleanTitle = rawTitle.replace(/\u2014|\u00b7/g, "-").trim();
  const fullTitle = cleanTitle.includes("Transport PG") ? cleanTitle : `${cleanTitle} | Transport PG`;
  const desc = `Interaktywna wizualizacja: ${cleanTitle}. Opracowanie do nauki na kierunku Transport PG.`;

  const block = [
    MARKER_START,
    `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />`,
    `<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />`,
    `<link rel="canonical" href="${escAttr(canonical)}" />`,
    `<meta name="description" content="${escAttr(desc)}" />`,
    `<meta property="og:site_name" content="Transport PG" />`,
    `<meta property="og:locale" content="pl_PL" />`,
    `<meta property="og:type" content="article" />`,
    `<meta property="og:title" content="${escAttr(fullTitle)}" />`,
    `<meta property="og:description" content="${escAttr(desc)}" />`,
    `<meta property="og:url" content="${escAttr(canonical)}" />`,
    `<meta property="og:image" content="${OG_IMAGE}" />`,
    `<meta property="og:image:secure_url" content="${OG_IMAGE}" />`,
    `<meta property="og:image:type" content="image/png" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${escAttr(cleanTitle)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escAttr(fullTitle)}" />`,
    `<meta name="twitter:description" content="${escAttr(desc)}" />`,
    `<meta name="twitter:image" content="${OG_IMAGE}" />`,
    MARKER_END,
  ].join("\n  ");

  const reExisting = new RegExp(`\\n?\\s*${MARKER_START}[\\s\\S]*?${MARKER_END}`, "m");
  let next = html;
  if (reExisting.test(next)) {
    next = next.replace(reExisting, `\n  ${block}`);
  } else if (/<\/head>/i.test(next)) {
    next = next.replace(/<\/head>/i, `  ${block}\n</head>`);
  } else {
    continue;
  }

  if (next !== html) {
    fs.writeFileSync(abs, next, "utf8");
    updated += 1;
  }

  if (lock?.files?.[relPosix]) {
    const buf = fs.readFileSync(abs);
    const sha = crypto.createHash("sha256").update(buf).digest("hex");
    if (lock.files[relPosix].sha256 !== sha || lock.files[relPosix].bytes !== buf.length) {
      lock.files[relPosix].sha256 = sha;
      lock.files[relPosix].bytes = buf.length;
      lockUpdated += 1;
    }
  }
}

if (lock && lockUpdated > 0) {
  fs.writeFileSync(LOCK_PATH, JSON.stringify(lock, null, 2) + "\n", "utf8");
}

console.log(`Processed ${files.length} reports, updated ${updated} HTML files, refreshed ${lockUpdated} lock entries.`);
