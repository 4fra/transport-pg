import { parse as parseYaml } from "yaml";
import type { SanitizerFinding } from "./sanitizer.js";

const STRONG_EN_WORDS = new Set([
  "the", "which", "following", "according", "between", "when", "where", "what",
  "because", "therefore", "however", "whereas", "although", "unless", "their",
  "these", "those", "acting", "moving", "applied", "assuming", "calculate",
  "determine", "evaluate", "identify", "describe", "explain", "statement",
  "expression", "equation", "variable", "velocity", "acceleration", "momentum",
  "matrices", "polynomial", "polynomials", "particle", "surface", "foundation",
  "inventory", "demand", "vehicle", "vessel", "alloy", "steel", "crystal",
  "increases", "decreases", "remains", "equals", "contains", "consists",
  "occurs", "causes", "prevents", "allows", "requires", "produces", "represents",
  "describes", "defines", "corresponds", "inferred", "source", "sources",
  "formula", "formulas", "description", "category", "flashcards", "kinematics",
  "dynamics", "logistics", "mathematics", "physics", "geometry", "mechanics",
  "questions", "answers", "explanation", "incorrect", "would", "should", "could",
  "might", "either", "neither", "always", "never", "without", "within", "through",
  "during", "against", "whose", "whether", "correctly", "implies", "equivalent",
  "propositional", "centripetal", "circular", "angular", "magnitude", "starting",
  "negation", "implication", "enterprise", "evaluating", "network", "operating",
  "currently", "relies", "safety", "stock", "regional", "distribution", "centers",
  "overview", "chapter", "summary", "properties", "materials", "structures",
  "equilibrium", "thermodynamics", "transportations", "railways", "shipping",
  "worksheet", "workbook", "exercise", "exercises", "solution", "solutions",
  "answer", "question", "correct", "wrong", "below", "above", "under", "about",
  "other", "another", "before", "after", "until", "while", "since", "both",
  "each", "every", "itself", "themselves", "something", "nothing", "everything",
  "from", "with", "into", "onto", "your", "they", "them", "been", "being",
  "were", "have", "does", "did", "will", "cannot", "must", "only", "still",
  "here", "there", "then", "than", "very", "also", "just", "more",
  "some", "such", "many", "much", "this", "that", "time", "path",
  "rest", "speed", "length", "height", "width", "angle", "point", "plane",
  "line", "solid", "hollow", "shear", "stress", "strain", "load", "beam",
  "soil", "wall", "bearing", "pressure", "fluid", "heat", "wave", "spring",
]);

const EN_PHRASE_RE =
  /\b(in\s+the|of\s+the|to\s+the|on\s+the|at\s+the|is\s+a|is\s+an|is\s+the|are\s+the|for\s+a|at\s+what|what\s+is|which\s+is|does\s+not|do\s+not|will\s+be|can\s+be|has\s+a|given\s+two|if\s+a|when\s+a|as\s+a|study\s+guide|mind\s+map|data\s+table|logic\s+quiz|physics\s+quiz|math\s+quiz|logistics\s+quiz|geometry\s+quiz|kinematics\s+quiz|dynamics\s+quiz|matrices\s+quiz|materials\s+quiz)\b/i;

const EN_TITLE_RE =
  /\b(quiz|flashcards|guide|overview|matrix|matrices|logic|limits|derivatives|polynomials|geometry|logistics|materials|transport)\b/i;

const PL_HINT_RE = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]|(?<![\p{L}\p{N}_])(jest|są|nie|oraz|lub|dla|przy|przez|jako|któr\p{L}*|gdzie|gdy|tylko|więc|wtedy|się|jej|jego|tym|tej|tego|można|należy|oblicz\p{L}*|wyznacz\p{L}*|podaj|wzór|wzor\p{L}*|zasad\p{L}*|ruch\p{L}*|ciał\p{L}*|sił\p{L}*|funkcj\p{L}*|macierz\p{L}*|układ\p{L}*|wartoś\p{L}*|własnoś\p{L}*|przekrój|fundament\p{L}*|zapas\p{L}*|sieć|stal\p{L}*|dynamik\p{L}*|kinematyk\p{L}*|kontroln\p{L}*|fizyk\p{L}*|matematyk\p{L}*|logistyk\p{L}*|geometri\p{L}*|budownictw\p{L}*|transportow\p{L}*|transportu|fisz\p{L}*|wielomian\p{L}*|granic\p{L}*|pochodn\p{L}*|podstaw\p{L}*|system\p{L}*|materiał\p{L}*|środk\p{L}*|zadań|zadani\p{L}*)(?![\p{L}\p{N}_])/iu;

function stripNoise(text: string): string {
  return text
    .replace(/\$\$[\s\S]*?\$\$/g, " ")
    .replace(/\$[^$]*\$/g, " ")
    .replace(/\\\[[\s\S]*?\\\]/g, " ")
    .replace(/\\\([\s\S]*?\\\)/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/\/[a-z0-9._/-]+/gi, " ")
    .replace(/\b(in\s+situ|in\s+vivo|ad\s+hoc|per\s+se|de\s+facto)\b/gi, " ")
    .replace(/\b(Just[- ]in[- ]Time|lead\s+time|safety\s+stock|Make[- ]to[- ]Stock|Make[- ]to[- ]Order|Assemble[- ]to[- ]Order|Engineer[- ]to[- ]Order|Reverse\s+Logistics|Bill\s+of\s+Materials|Material(?:s)?\s+Requirements\s+Planning|Master\s+Production\s+Schedule|Distribution\s+(?:Requirements|Resource)\s+Planning|Demand[- ]Responsive\s+Transport|Mobility\s+on\s+Demand|Reorder\s+Point)\b/gi, " ")
    .replace(/\(\s*Demand\s*\)/gi, " ")
    .replace(/\\text\{[^}]*\}/g, " ")
    .replace(/\\[a-zA-Z]+/g, " ");
}

function checkSegment(file: string, label: string, text: string, strictTitle = false): SanitizerFinding[] {
  const cleaned = stripNoise(text);
  const findings: SanitizerFinding[] = [];
  const phraseMatch = cleaned.match(EN_PHRASE_RE);
  if (phraseMatch) {
    findings.push({ file, rule: "non-polish-content", excerpt: `${label}: EN phrase "${phraseMatch[0]}"` });
    return findings;
  }
  const tokens = cleaned.match(/[A-Za-z]+/g) ?? [];
  const enHits: string[] = [];
  for (const tok of tokens) {
    const low = tok.toLowerCase();
    if (STRONG_EN_WORDS.has(low)) enHits.push(tok);
  }
  if (enHits.length > 0) {
    findings.push({
      file,
      rule: "non-polish-content",
      excerpt: `${label}: EN word(s) "${[...new Set(enHits)].slice(0, 4).join(", ")}"`,
    });
    return findings;
  }
  if (strictTitle && EN_TITLE_RE.test(cleaned) && !PL_HINT_RE.test(cleaned)) {
    // Allow standalone Polish loanword "quiz" only when surrounded by Polish words (checked above via PL_HINT_RE)
    if (!/^\s*quiz\s*$/i.test(cleaned)) {
      findings.push({ file, rule: "non-polish-content", excerpt: `${label}: EN title "${cleaned.trim().slice(0, 60)}"` });
    }
  }
  return findings;
}

function checkJson(file: string, raw: string): SanitizerFinding[] {
  const data = JSON.parse(raw) as Record<string, unknown>;
  const findings: SanitizerFinding[] = [];
  if (typeof data.title === "string") {
    findings.push(...checkSegment(file, "title", data.title, true));
  }
  if (Array.isArray(data.questions)) {
    data.questions.forEach((q: Record<string, unknown>, i: number) => {
      if (typeof q.prompt === "string") findings.push(...checkSegment(file, `q${i + 1}.prompt`, q.prompt));
      if (Array.isArray(q.options)) {
        q.options.forEach((o, j) => {
          if (typeof o === "string") findings.push(...checkSegment(file, `q${i + 1}.opt${j + 1}`, o));
        });
      }
      if (typeof q.explanation === "string") {
        findings.push(...checkSegment(file, `q${i + 1}.explanation`, q.explanation));
      }
    });
  }
  if (Array.isArray(data.cards)) {
    data.cards.forEach((c: Record<string, unknown>, i: number) => {
      if (typeof c.front === "string") findings.push(...checkSegment(file, `card${i + 1}.front`, c.front));
      if (typeof c.back === "string") findings.push(...checkSegment(file, `card${i + 1}.back`, c.back));
    });
  }
  if (Array.isArray(data.problems)) {
    data.problems.forEach((p: Record<string, unknown>, i: number) => {
      if (typeof p.statementMd === "string") findings.push(...checkSegment(file, `p${i + 1}.statement`, p.statementMd));
      if (Array.isArray(p.hints)) {
        p.hints.forEach((h, j) => {
          if (typeof h === "string") findings.push(...checkSegment(file, `p${i + 1}.hint${j + 1}`, h));
        });
      }
      if (Array.isArray(p.solutionStepsMd)) {
        p.solutionStepsMd.forEach((s, j) => {
          if (typeof s === "string") findings.push(...checkSegment(file, `p${i + 1}.step${j + 1}`, s));
        });
      }
      if (typeof p.answerMd === "string") findings.push(...checkSegment(file, `p${i + 1}.answer`, p.answerMd));
    });
  }
  if (typeof data.name === "string" && !data.questions && !data.cards && !data.problems) {
    const walk = (node: Record<string, unknown>, loc: string) => {
      if (typeof node.name === "string") findings.push(...checkSegment(file, loc, node.name));
      if (Array.isArray(node.children)) {
        node.children.forEach((ch, idx) => walk(ch as Record<string, unknown>, `${loc}.${idx + 1}`));
      }
    };
    walk(data, "mindmap");
  }
  return findings;
}

function checkHtml(file: string, raw: string): SanitizerFinding[] {
  const findings: SanitizerFinding[] = [];
  const titleMatch = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch?.[1]) {
    findings.push(...checkSegment(file, "html.title", titleMatch[1], true));
  }
  const visible = raw
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z]+;|&#\d+;/gi, " ");
  const cleaned = stripNoise(visible);
  const tokens = cleaned.match(/[A-Za-z]+/g) ?? [];
  const enHits = tokens.filter((t) => STRONG_EN_WORDS.has(t.toLowerCase()));
  const phraseMatch = cleaned.match(EN_PHRASE_RE);
  if (phraseMatch || enHits.length >= 2) {
    findings.push({
      file,
      rule: "non-polish-content",
      excerpt: phraseMatch
        ? `html EN phrase "${phraseMatch[0]}"`
        : `html EN words "${[...new Set(enHits)].slice(0, 6).join(", ")}" (${enHits.length})`,
    });
  } else if (!PL_HINT_RE.test(cleaned) && tokens.length >= 10) {
    findings.push({ file, rule: "non-polish-content", excerpt: "html lacks Polish text markers" });
  }
  return findings;
}

function checkCsv(file: string, raw: string): SanitizerFinding[] {
  const findings: SanitizerFinding[] = [];
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines[0]) {
    findings.push(...checkSegment(file, "csv.header", lines[0]));
  }
  lines.slice(1).forEach((line, idx) => {
    findings.push(...checkSegment(file, `csv.row${idx + 2}`, line));
  });
  return findings;
}

function checkYaml(file: string, raw: string): SanitizerFinding[] {
  const doc = parseYaml(raw) as Record<string, unknown>;
  const findings: SanitizerFinding[] = [];
  const skipKeys = new Set(["slug", "url", "updatedAt", "interactiveReportPath", "problemSetPath", "quizPath", "flashcardsPath", "guidePath", "mindMapPath", "dataTablePath", "audioPath"]);
  const walk = (val: unknown, loc: string, key?: string) => {
    if (key && skipKeys.has(key)) return;
    if (typeof val === "string") {
      findings.push(...checkSegment(file, loc, val));
    } else if (Array.isArray(val)) {
      val.forEach((v, i) => walk(v, `${loc}[${i}]`));
    } else if (val && typeof val === "object") {
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        walk(v, `${loc}.${k}`, k);
      }
    }
  };
  walk(doc, "yaml");
  return findings;
}

export function checkPolishLanguage(file: string, raw: string): SanitizerFinding[] {
  const low = file.toLowerCase();
  if (low.endsWith(".json")) return checkJson(file, raw);
  if (low.endsWith(".html")) return checkHtml(file, raw);
  if (low.endsWith(".csv")) return checkCsv(file, raw);
  if (low.endsWith(".yaml") || low.endsWith(".yml")) return checkYaml(file, raw);
  return checkSegment(file, "text", raw);
}
