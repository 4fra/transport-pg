import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const REPORTS_DIR = path.join(ROOT, "public/reports");
const CONTENT_DIR = path.join(ROOT, "content");

const EXTERNAL_LIB_CDN_RE = /https?:\/\/(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)\//i;
const RAW_LATEX_CMD_RE =
  /\\(?:frac|dfrac|tfrac|sqrt|cdot|times|omega|alpha|beta|gamma|delta|Delta|phi|varphi|theta|pi|sigma|mu|lambda|sin|cos|tan|vec|left|right|text|mathrm|sum|lim|le|ge|leq|geq|neq|approx|pm)\b/;
const PURE_TEX_KEY_RE = /(?:latex|formula|expr|tex)$/i;

function walk(dir: string, ext: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(abs, ext));
    else if (entry.name.endsWith(ext)) out.push(abs);
  }
  return out.sort();
}

describe("LaTeX & Local Report Assets Integrity", () => {
  it("keeps all required KaTeX sources (copied by copy-katex.mjs) and vendored libs in place", () => {
    const required = [
      "node_modules/katex/dist/katex.min.css",
      "node_modules/katex/dist/katex.min.js",
      "node_modules/katex/dist/contrib/auto-render.min.js",
      "public/vendor/chart.umd.min.js",
      "public/vendor/lucide.min.js",
    ];
    for (const rel of required) {
      const abs = path.join(ROOT, rel);
      expect(fs.existsSync(abs), `missing ${rel}`).toBe(true);
      expect(fs.statSync(abs).size, `${rel} is empty`).toBeGreaterThan(1000);
    }
    const copyScript = fs.readFileSync(path.join(ROOT, "scripts/copy-katex.mjs"), "utf8");
    expect(copyScript).toContain("katex.min.css");
    expect(copyScript).toContain("katex.min.js");
    expect(copyScript).toContain("auto-render.min.js");
  });

  it("forbids external CDN URLs for KaTeX/Chart.js/Lucide in all standalone HTML reports", () => {
    const violations: string[] = [];
    for (const abs of walk(REPORTS_DIR, ".html")) {
      const rel = path.relative(ROOT, abs);
      const html = fs.readFileSync(abs, "utf8");
      const m = html.match(EXTERNAL_LIB_CDN_RE);
      if (m) violations.push(`${rel}: ${m[0]}`);
    }
    expect(violations).toEqual([]);
  });

  it("ensures every report with LaTeX syntax loads local KaTeX CSS, JS, and auto-render when needed", () => {
    const violations: string[] = [];
    for (const abs of walk(REPORTS_DIR, ".html")) {
      const rel = path.relative(ROOT, abs);
      const html = fs.readFileSync(abs, "utf8");
      const noTpl = html.replace(/\$\{[^}]*\}/g, "");
      const hasLatex =
        /katex/i.test(html) ||
        RAW_LATEX_CMD_RE.test(noTpl) ||
        /\$\$[\s\S]{1,200}?\$\$/.test(noTpl) ||
        /\\\([\s\S]{1,120}?\\\)/.test(noTpl) ||
        /\\\[[\s\S]{1,200}?\\\]/.test(noTpl);

      if (!hasLatex) continue;

      if (!html.includes('href="/katex/katex.min.css"')) {
        violations.push(`${rel}: missing local /katex/katex.min.css`);
      }
      if (!html.includes('src="/katex/katex.min.js"')) {
        violations.push(`${rel}: missing local /katex/katex.min.js`);
      }
      if (html.includes("renderMathInElement") && !html.includes('src="/katex/contrib/auto-render.min.js"')) {
        violations.push(`${rel}: uses renderMathInElement without /katex/contrib/auto-render.min.js`);
      }
    }
    expect(violations).toEqual([]);
  });

  it("forbids raw LaTeX commands outside $...$ / $$...$$ in content JSON prose fields", () => {
    const violations: string[] = [];
    for (const abs of walk(CONTENT_DIR, ".json")) {
      if (path.basename(abs) === "lock.json") continue;
      const rel = path.relative(ROOT, abs);
      const data: unknown = JSON.parse(fs.readFileSync(abs, "utf8"));

      const scan = (val: unknown, jsonPath: string, keyName: string) => {
        if (typeof val === "string") {
          const stripped = val.replaceAll("\\$", "");
          const hasOddBlock = (stripped.match(/\$\$/g)?.length ?? 0) % 2 !== 0;
          if (hasOddBlock) {
            violations.push(`${rel} ${jsonPath}: unbalanced $$`);
            return;
          }
          const noBlocks = stripped.replace(/\$\$[\s\S]*?\$\$/g, " ");
          if ((noBlocks.match(/\$/g)?.length ?? 0) % 2 !== 0) {
            violations.push(`${rel} ${jsonPath}: unbalanced $`);
            return;
          }
          if (!PURE_TEX_KEY_RE.test(keyName)) {
            const noMath = noBlocks.replace(/\$[^$]*\$/g, " ");
            const raw = noMath.match(RAW_LATEX_CMD_RE);
            if (raw) {
              violations.push(`${rel} ${jsonPath}: raw ${raw[0]} outside $...$ (${val.slice(0, 60)})`);
            }
          }
        } else if (Array.isArray(val)) {
          val.forEach((item, i) => scan(item, `${jsonPath}[${i}]`, keyName));
        } else if (val && typeof val === "object") {
          for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
            scan(v, `${jsonPath}.${k}`, k);
          }
        }
      };

      scan(data, "$", "");
    }
    expect(violations).toEqual([]);
  });
});
