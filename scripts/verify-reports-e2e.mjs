import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");
const REPORTS_DIR = path.join(DIST, "reports/s1");
const SERVER_SRC = fs.readFileSync(path.join(ROOT, "server/index.mjs"), "utf8");

// Read exact production CSP header directly from server/index.mjs.
const cspMatch = SERVER_SRC.match(/"Content-Security-Policy"\s*:\s*"([^"]+)"/);
if (!cspMatch) throw new Error("Could not extract Content-Security-Policy from server/index.mjs");
const CSP = cspMatch[1];

const PLAYWRIGHT_PATH =
  process.env.PLAYWRIGHT_CORE || "/home/fra/xoss-gpx-ro-converter/web/node_modules/playwright-core";
const CHROMIUM_PATH = process.env.CHROMIUM_PATH || "/usr/bin/chromium";
const SHOT_DIR = process.env.SHOT_DIR || "";
const SHOT_TARGETS = new Set([
  "fizyka/kinematyka.html",
  "fizyka/ruch-drgajacy.html",
  "fizyka/bryla-sztywna.html",
  "matematyka/granice-funkcji.html",
  "podstawy-logistyki/podstawy-i-zapasy.html",
]);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

function walkHtml(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkHtml(abs));
    else if (entry.name.endsWith(".html")) out.push(abs);
  }
  return out.sort();
}

function startServer() {
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
    const file = path.join(DIST, urlPath);
    if (!file.startsWith(DIST) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404);
      res.end("Not Found");
      return;
    }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Content-Security-Policy": CSP,
    });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

const { chromium } = require(PLAYWRIGHT_PATH);
const server = await startServer();
const port = server.address().port;
const browser = await chromium.launch({ executablePath: CHROMIUM_PATH, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

// Block external Google Fonts so offline/fast runs never stall on font timeouts.
await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) => route.abort());

const files = walkHtml(REPORTS_DIR);
const failures = [];
let katexReports = 0;
let totalKatexNodes = 0;

if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });

for (const abs of files) {
  const rel = path.relative(REPORTS_DIR, abs).split(path.sep).join("/");
  const html = fs.readFileSync(abs, "utf8");
  const expectsKatex = html.includes("/katex/katex.min.js");
  const expectsChart = html.includes("/vendor/chart.umd.min.js");
  const expectsLucide = html.includes("/vendor/lucide.min.js");

  const errors = [];
  const onConsole = (m) => {
    if (m.type() !== "error") return;
    const text = m.text();
    // Ignore expected aborted Google Fonts requests (documented out-of-scope).
    if (text.includes("fonts.googleapis.com") || text.includes("fonts.gstatic.com")) return;
    errors.push(text);
  };
  const onPageErr = (e) => errors.push(`PAGEERR: ${e.message}`);
  page.on("console", onConsole);
  page.on("pageerror", onPageErr);

  await page.goto(`http://127.0.0.1:${port}/reports/s1/${rel}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(150);

  const stats = await page.evaluate(async () => {
    await document.fonts.ready;
    const katexNodes = document.querySelectorAll(".katex").length;
    const katexErrors = document.querySelectorAll(".katex-error").length;
    const loadedKatexFonts = [...document.fonts].filter(
      (f) => f.family.includes("KaTeX") && f.status === "loaded",
    ).length;
    const lucideSvgs = document.querySelectorAll("svg.lucide").length;
    const hasLucideGlobal = typeof window.lucide === "object" && window.lucide !== null;
    const hasChartGlobal = typeof window.Chart === "function";
    const hasKatexGlobal = typeof window.katex === "object" && window.katex !== null;
    // Strip rendered .katex trees before checking for leftover raw LaTeX text.
    const clone = document.body.cloneNode(true);
    clone.querySelectorAll(".katex, script, style").forEach((el) => el.remove());
    const text = clone.innerText || "";
    const rawDollar = text.match(/\$[^$\n]{1,60}\$|\$\$/);
    const rawParen = text.match(/\\\(|\\\[/);
    const rawCmd = text.match(
      /\\(?:frac|dfrac|sqrt|omega|cdot|Delta|alpha|beta|varphi|theta|sigma|mu|lambda|sum|lim|le|ge|leq|geq|neq|approx)\b/,
    );
    return {
      katexNodes,
      katexErrors,
      loadedKatexFonts,
      lucideSvgs,
      hasChartGlobal,
      hasLucideGlobal,
      hasKatexGlobal,
      rawDollar: rawDollar ? rawDollar[0].slice(0, 40) : null,
      rawParen: rawParen ? rawParen[0] : null,
      rawCmd: rawCmd ? rawCmd[0] : null,
    };
  });

  if (SHOT_DIR && SHOT_TARGETS.has(rel)) {
    const outName = rel.replaceAll("/", "__").replace(/\.html$/, ".png");
    await page.screenshot({ path: path.join(SHOT_DIR, outName), fullPage: false });
  }

  page.off("console", onConsole);
  page.off("pageerror", onPageErr);

  const reasons = [];
  if (errors.length > 0) reasons.push(`console/page errors (${errors.length}): ${errors[0].slice(0, 120)}`);
  if (expectsKatex) {
    katexReports += 1;
    totalKatexNodes += stats.katexNodes;
    if (!stats.hasKatexGlobal) reasons.push("window.katex missing");
    if (stats.katexNodes === 0) reasons.push(".katex count is 0");
    if (stats.katexErrors > 0) reasons.push(`.katex-error=${stats.katexErrors}`);
    if (stats.loadedKatexFonts === 0) reasons.push("no KaTeX fonts loaded");
  }
  if (expectsChart && !stats.hasChartGlobal) reasons.push("window.Chart missing");
  if (expectsLucide && !stats.hasLucideGlobal) reasons.push("window.lucide missing");
  if (expectsLucide && html.includes("data-lucide=") && stats.lucideSvgs === 0) {
    reasons.push("has data-lucide= but no svg.lucide rendered");
  }
  if (stats.rawDollar) reasons.push(`raw $: ${stats.rawDollar}`);
  if (stats.rawParen) reasons.push(`raw ${stats.rawParen}`);
  if (stats.rawCmd) reasons.push(`raw ${stats.rawCmd}`);

  const mark = reasons.length === 0 ? "PASS" : "FAIL";
  const info = expectsKatex
    ? `katex=${String(stats.katexNodes).padStart(3)} fonts=${String(stats.loadedKatexFonts).padStart(2)}`
    : "no-katex      ";
  console.log(`${mark} ${rel.padEnd(55)} | ${info} | errs=${errors.length}`);
  if (reasons.length > 0) {
    failures.push({ rel, reasons });
    console.log(`     -> ${reasons.join(" ; ")}`);
  }
}

await browser.close();
server.close();

console.log(`\nSummary: ${files.length - failures.length}/${files.length} PASS, ${katexReports} KaTeX reports, ${totalKatexNodes} rendered .katex nodes.`);
if (failures.length > 0) process.exit(1);
