import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface SanitizerFinding {
  file: string;
  rule: string;
  excerpt: string;
}

const FORBIDDEN_RULES: ReadonlyArray<{ name: string; pattern: RegExp }> = [
  { name: "source-file-ext", pattern: /\.(m4a|mp3|wav|xopp|pptx|docx)(?![\p{L}\p{N}_])/iu },
  {
    name: "recording-leak",
    pattern:
      /(?<![\p{L}\p{N}_])(z\s+nagrania|nagranie\s+(wyk[łl]adu|[ćc]wicze[ńn])|podczas\s+nagrania|transkrypcj\p{L}*)(?![\p{L}\p{N}_])/iu,
  },
  {
    name: "lecturer-quote",
    pattern:
      /(?<![\p{L}\p{N}_])(prowadz[ąa]cy\s+(m[óo]wi[łl]|powiedzia[łl]|wspomnia[łl])|wyk[łl]adowca\s+(m[óo]wi[łl]|powiedzia[łl]))(?![\p{L}\p{N}_])/iu,
  },
  {
    name: "exam-archive-leak",
    pattern:
      /(?<![\p{L}\p{N}_])(baza\s+kolokwi[óo]w|kolokwium\s+z\s+20\d{2}|z\s+zeszł?ych\s+lat|z\s+poprzednich\s+lat|opracowano\s+na\s+podstawie)(?![\p{L}\p{N}_])/iu,
  },
  { name: "pdf-source-ref", pattern: /(?<![\p{L}\p{N}_])z\s+pliku\s+[^\s]{1,80}\.pdf(?![\p{L}\p{N}_])/iu },
  { name: "drive-url", pattern: /drive\.google\.com/i },
  { name: "notebooklm-url", pattern: /notebooklm\.google\.com/i },
];

const LIGHT_BG_RE = /--(?:bg|background)\s*:\s*(#fff(?:fff)?|#faf9f5|#f8f9fa|#f5f5f5|#ffffff)\b/i;

export function checkDarkTheme(file: string, html: string): SanitizerFinding[] {
  const head = html.slice(0, 8000);
  const findings: SanitizerFinding[] = [];
  if (/color-scheme\s*:\s*light\b/i.test(head)) {
    findings.push({ file, rule: "dark-theme", excerpt: "color-scheme: light detected" });
  }
  const lightBg = head.match(LIGHT_BG_RE);
  if (lightBg && lightBg[1]) {
    findings.push({ file, rule: "dark-theme", excerpt: `light root background ${lightBg[1]}` });
  }
  if (!/color-scheme\s*:\s*dark\b/i.test(head)) {
    findings.push({ file, rule: "dark-theme", excerpt: "missing color-scheme: dark" });
  }
  return findings;
}

export function loadExternalDenylist(): string[] {
  const terms = new Set<string>();
  const envVal = process.env.SANITIZER_DENYLIST ?? "";
  for (const line of envVal.split(/\r?\n/)) {
    const t = line.trim();
    if (t && !t.startsWith("#")) terms.add(t);
  }
  const denyFile =
    process.env.SANITIZER_DENYLIST_FILE ??
    path.join(os.homedir(), ".config", "transport-pg", "denylist.txt");
  if (fs.existsSync(denyFile)) {
    for (const line of fs.readFileSync(denyFile, "utf8").split(/\r?\n/)) {
      const t = line.trim();
      if (t && !t.startsWith("#")) terms.add(t);
    }
  }
  return [...terms];
}

export function checkKatexDelimiters(text: string): string | null {
  let i = 0;
  let inBlock = false;
  let inInline = false;
  while (i < text.length) {
    if (text[i] === "\\") { i += 2; continue; }
    if (text[i] === "$" && text[i + 1] === "$") {
      if (!inInline) inBlock = !inBlock;
      i += 2;
      continue;
    }
    if (text[i] === "$" && !inBlock) inInline = !inInline;
    i += 1;
  }
  if (inBlock) return "Unbalanced block math delimiter ($$)";
  if (inInline) return "Unbalanced inline math delimiter ($)";
  return null;
}

export function scanText(
  file: string,
  text: string,
  options: { checkMath?: boolean; checkSlop?: boolean; extraDenylist?: string[] } = {},
): SanitizerFinding[] {
  const findings: SanitizerFinding[] = [];
  for (const rule of FORBIDDEN_RULES) {
    const match = text.match(rule.pattern);
    if (match && match[0]) {
      findings.push({ file, rule: rule.name, excerpt: match[0].slice(0, 80) });
    }
  }
  const denylist = options.extraDenylist ?? loadExternalDenylist();
  const lower = text.toLowerCase();
  for (const term of denylist) {
    if (term.length >= 2 && lower.includes(term.toLowerCase())) {
      findings.push({ file, rule: "external-denylist", excerpt: "[redacted]" });
    }
  }
  if (options.checkMath) {
    const mathErr = checkKatexDelimiters(text);
    if (mathErr) findings.push({ file, rule: "katex-balance", excerpt: mathErr });
  }
  if (options.checkSlop && /\u2014/.test(text)) {
    findings.push({ file, rule: "em-dash-slop", excerpt: "forbidden em-dash (—)" });
  }
  return findings;
}

export async function runSemanticAuditOllama(
  text: string,
  options: { model?: string; endpoint?: string } = {},
): Promise<{ pass: boolean; reason: string }> {
  const model = options.model ?? process.env.OLLAMA_MODEL ?? "qwen3.5:9b";
  const endpoint = options.endpoint ?? "http://127.0.0.1:11434/api/chat";
  const prompt = [
    "Audit this Polish university study material strictly for publication.",
    "Check for any subtle source/recording/lecturer/past-exam leaks or broken Polish wording.",
    'Reply ONLY with JSON: {"pass": true/false, "reason": "short explanation"}',
    "---",
    text.slice(0, 6000),
  ].join("\n");
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model, stream: false, think: false,
      options: { num_ctx: 3072, num_gpu: 99 },
      messages: [{ role: "user", content: prompt }],
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Ollama audit failed with HTTP ${res.status}`);
  const data = (await res.json()) as { message?: { content?: string } };
  const raw = data.message?.content?.trim() ?? "";
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) return { pass: false, reason: `Non-JSON response from ${model}` };
  const parsed = JSON.parse(m[0]) as { pass?: boolean; reason?: string };
  return { pass: parsed.pass === true, reason: String(parsed.reason ?? "No reason") };
}
