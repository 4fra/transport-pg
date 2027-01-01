import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const REPORTS_DIR = path.join(ROOT, "public/reports");
const LOCK_PATH = path.join(ROOT, "content/lock.json");

const REPLACEMENTS = [
  [/https:\/\/cdn\.jsdelivr\.net\/npm\/katex@[^/"']+\/dist\/katex\.min\.css/g, "/katex/katex.min.css"],
  [/https:\/\/cdn\.jsdelivr\.net\/npm\/katex@[^/"']+\/dist\/katex\.min\.js/g, "/katex/katex.min.js"],
  [
    /https:\/\/cdn\.jsdelivr\.net\/npm\/katex@[^/"']+\/dist\/contrib\/auto-render\.min\.js/g,
    "/katex/contrib/auto-render.min.js",
  ],
  [/https:\/\/cdn\.jsdelivr\.net\/npm\/chart\.js@[^/"']+\/dist\/chart\.umd\.min\.js/g, "/vendor/chart.umd.min.js"],
  [/https:\/\/unpkg\.com\/lucide@[^/"']+\/dist\/umd\/lucide\.min\.js/g, "/vendor/lucide.min.js"],
];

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

const files = walkHtml(REPORTS_DIR);
const lock = fs.existsSync(LOCK_PATH) ? JSON.parse(fs.readFileSync(LOCK_PATH, "utf8")) : null;
let updated = 0;
let lockUpdated = 0;

for (const abs of files) {
  const relPosix = path.relative(ROOT, abs).split(path.sep).join("/");
  const html = fs.readFileSync(abs, "utf8");
  let next = html;
  for (const [pattern, replacement] of REPLACEMENTS) {
    next = next.replace(pattern, replacement);
  }

  // Strip integrity attributes from localized local assets so version bumps never break loading.
  next = next.replace(
    /<(script|link)([^>]*\b(?:src|href)="\/(?:katex|vendor)\/[^"]+"[^>]*?)>/gi,
    (match, tag, attrs) => {
      const cleaned = attrs
        .replace(/\s+integrity="[^"]*"/gi, "")
        .replace(/\s+crossorigin(?:="[^"]*")?/gi, "");
      return `<${tag}${cleaned}>`;
    },
  );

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

console.log(`Localized ${updated}/${files.length} reports, refreshed ${lockUpdated} lock entries.`);
