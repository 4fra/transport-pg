import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { catalogSchema, problemSetSchema } from "../../src/schemas/content.js";
import { checkCatalogCoverage } from "./coverageGuard.js";
import { checkPolishLanguage } from "./languageGuard.js";
import { verifyLockfile, writeLockfile } from "./lockfile.js";
import {
  downloadStudioFile,
  downloadStudioFlashcards,
  downloadStudioQuiz,
  downloadStudioSite,
  listStudioArtifacts,
  loadSourcesConfig,
} from "./nlmClient.js";
import { injectTopBar } from "./normalizer.js";
import { verifyRepoClean } from "./repoGuard.js";
import { checkDarkTheme, runSemanticAuditOllama, scanText } from "./sanitizer.js";
import { verifyProblemSet } from "./sympyVerifier.js";

const TEXT_EXTS = new Set([".md", ".json", ".html", ".csv", ".yaml", ".yml"]);
const ROOT = process.cwd();

function collectTextFiles(dir: string): string[] {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    const rel = path.posix.join(dir, entry.name);
    if (rel === "content/lock.json") continue;
    if (entry.isDirectory()) out.push(...collectTextFiles(rel));
    else if (TEXT_EXTS.has(path.extname(entry.name).toLowerCase())) out.push(rel);
  }
  return out;
}

function cmdVerifyRepoClean(): number {
  const res = verifyRepoClean(ROOT);
  if (!res.ok) {
    console.error("FAIL verify:repo-clean", res.error ?? res.violations);
    return 1;
  }
  console.log("PASS verify:repo-clean (0 forbidden tracked paths)");
  return 0;
}

function cmdVerifyLock(): number {
  const res = verifyLockfile(ROOT);
  if (!res.ok) {
    console.error("FAIL verify:lock", res);
    return 1;
  }
  console.log("PASS verify:lock");
  return 0;
}

async function cmdVerifySanitize(semantic: boolean): Promise<number> {
  const files = [...collectTextFiles("content"), ...collectTextFiles("public/reports")];
  const findings = [];
  for (const rel of files) {
    const raw = fs.readFileSync(path.join(ROOT, rel), "utf8");
    const checkMath = rel.endsWith(".json") || rel.endsWith(".md");
    const checkSlop = rel.startsWith("content/");
    findings.push(...scanText(rel, raw, { checkMath, checkSlop }));
    findings.push(...checkPolishLanguage(rel, raw));
    if (rel.includes("/problems/") && rel.endsWith(".json")) {
      const ps = problemSetSchema.parse(JSON.parse(raw));
      const mathChecks = verifyProblemSet(ps);
      for (const mc of mathChecks) {
        if (!mc.ok) findings.push({ file: rel, rule: "sympy-fail", excerpt: `${mc.id}: ${mc.error}` });
      }
    }
    if (semantic && rel.endsWith(".json")) {
      const audit = await runSemanticAuditOllama(raw);
      if (!audit.pass) findings.push({ file: rel, rule: "semantic-audit", excerpt: audit.reason });
    }
  }
  const catalogRaw = fs.readFileSync(path.join(ROOT, "content/catalog.yaml"), "utf8");
  catalogSchema.parse(parseYaml(catalogRaw));
  if (findings.length > 0) {
    console.error("FAIL verify:sanitize", findings);
    return 1;
  }
  console.log(`PASS verify:sanitize (${files.length} files scanned)`);
  return 0;
}

function cmdDiscover(): number {
  const cfg = loadSourcesConfig();
  for (const s of cfg.subjects) {
    const artifacts = listStudioArtifacts(s.notebookId);
    console.log(`\n=== ${s.title} (${s.slug}) — ${artifacts.length} artifacts ===`);
    for (const a of artifacts) {
      console.log(`  [${a.type}] ${a.id} (${a.status}) ${a.title ?? ""}`);
    }
  }
  return 0;
}

function parseFlag(args: string[], name: string): string | undefined {
  const idx = args.indexOf(name);
  return idx >= 0 ? args[idx + 1] : undefined;
}

function cmdPull(args: string[]): number {
  const [subjectSlug, artifactId] = args;
  const topic = parseFlag(args, "--topic");
  const title = parseFlag(args, "--title") ?? topic ?? "Raport";
  const kind = parseFlag(args, "--type") ?? "site";
  if (!subjectSlug || !artifactId || !topic) {
    console.error("Usage: pnpm sync:pull <subject> <artifactId> --topic <slug> [--title '...'] [--type site|file|quiz|flashcards]");
    return 1;
  }
  const cfg = loadSourcesConfig();
  const subject = cfg.subjects.find((s) => s.slug === subjectSlug);
  if (!subject) throw new Error(`Unknown subject: ${subjectSlug}`);
  if (kind === "quiz" || kind === "flashcards") {
    const outPath = path.join(ROOT, "staging", `${subjectSlug}--${topic}.${kind}.json`);
    if (kind === "quiz") downloadStudioQuiz(subject.notebookId, artifactId, outPath);
    else downloadStudioFlashcards(subject.notebookId, artifactId, outPath);
    console.log(`STAGED RAW ${kind.toUpperCase()}: ${outPath}`);
    return 0;
  }
  const outPath = path.join(ROOT, "staging", `${subjectSlug}--${topic}.html`);
  if (kind === "file") downloadStudioFile(subject.notebookId, artifactId, outPath);
  else downloadStudioSite(subject.notebookId, artifactId, outPath);
  const raw = fs.readFileSync(outPath, "utf8");
  const normalized = injectTopBar(raw, {
    backHref: `/${cfg.semester}/${subjectSlug}`,
    subjectLabel: subject.title,
    topicLabel: title,
  });
  fs.writeFileSync(outPath, normalized, "utf8");
  const findings = [...scanText(outPath, normalized), ...checkPolishLanguage(outPath, normalized)];
  if (findings.length > 0) {
    console.error("BLOCKED in staging by Zero-Sus / Polish-Only Gate:", findings);
    return 1;
  }
  console.log(`STAGED PASS: ${outPath}`);
  return 0;
}

function cmdApprove(args: string[]): number {
  const fileName = args[0];
  if (!fileName) {
    console.error("Usage: pnpm sync:approve <staging-file.html>");
    return 1;
  }
  const src = path.join(ROOT, "staging", fileName);
  const match = fileName.match(/^([a-z0-9-]+)--([a-z0-9-]+)\.html$/);
  if (!match || !match[1] || !match[2] || !fs.existsSync(src)) {
    console.error("Expected staging/<subject>--<topic>.html");
    return 1;
  }
  const raw = fs.readFileSync(src, "utf8");
  const findings = [...scanText(fileName, raw), ...checkPolishLanguage(fileName, raw)];
  if (findings.length > 0) {
    console.error("REFUSED approve — Zero-Sus / Polish-Only Gate failed:", findings);
    return 1;
  }
  const cfg = loadSourcesConfig();
  const dest = path.join(ROOT, "public", "reports", cfg.semester, match[1], `${match[2]}.html`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  writeLockfile(ROOT);
  console.log(`APPROVED: ${dest} (lock.json updated)`);
  return 0;
}

function cmdVerifyDarkTheme(): number {
  const htmlFiles = collectTextFiles("public/reports").filter((f) => f.endsWith(".html"));
  const findings = [];
  for (const rel of htmlFiles) {
    const raw = fs.readFileSync(path.join(ROOT, rel), "utf8");
    findings.push(...checkDarkTheme(rel, raw));
  }
  if (findings.length > 0) {
    console.error("FAIL verify:dark-theme", findings);
    return 1;
  }
  console.log(`PASS verify:dark-theme (${htmlFiles.length} HTML reports verified dark)`);
  return 0;
}

function cmdVerifyCoverage(strict: boolean): number {
  const catalogRaw = fs.readFileSync(path.join(ROOT, "content/catalog.yaml"), "utf8");
  const catalog = catalogSchema.parse(parseYaml(catalogRaw));
  const issues = checkCatalogCoverage(catalog, ROOT, { strict });
  if (issues.length > 0) {
    console.error(`FAIL verify:coverage (${issues.length} issues)`, issues);
    return 1;
  }
  console.log(`PASS verify:coverage (strict=${strict})`);
  return 0;
}

async function main(): Promise<number> {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === "verify:repo-clean") return cmdVerifyRepoClean();
  if (cmd === "verify:lock") return cmdVerifyLock();
  if (cmd === "verify:sanitize") return cmdVerifySanitize(rest.includes("--semantic"));
  if (cmd === "verify:dark-theme") return cmdVerifyDarkTheme();
  if (cmd === "verify:coverage") return cmdVerifyCoverage(rest.includes("--strict"));
  if (cmd === "verify:all") {
    const a = cmdVerifyRepoClean();
    const b = cmdVerifyLock();
    const c = await cmdVerifySanitize(rest.includes("--semantic"));
    const d = rest.includes("--strict") ? cmdVerifyDarkTheme() : 0;
    const e = rest.includes("--strict") ? cmdVerifyCoverage(true) : 0;
    return a === 0 && b === 0 && c === 0 && d === 0 && e === 0 ? 0 : 1;
  }
  if (cmd === "discover") return cmdDiscover();
  if (cmd === "pull") return cmdPull(rest);
  if (cmd === "check") return cmdVerifySanitize(rest.includes("--semantic"));
  if (cmd === "approve") return cmdApprove(rest);
  console.error(`Unknown command: ${cmd}`);
  return 1;
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
