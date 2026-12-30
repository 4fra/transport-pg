import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { lockfileSchema, type LockEntry, type Lockfile } from "../../src/schemas/content.js";
import { NORMALIZER_VERSION } from "./normalizer.js";

const LOCKFILE_REL = "content/lock.json";
const LOCKED_ROOTS = ["content", "public/reports"];

export function sha256Buffer(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export function inferLockKind(relPath: string): LockEntry["kind"] {
  if (relPath === "content/catalog.yaml") return "catalog";
  if (relPath.startsWith("public/reports/") && relPath.endsWith(".html")) return "report-html";
  if (relPath.includes("/problems/") && relPath.endsWith(".json")) return "problem-set";
  if (relPath.includes("/quizzes/") && relPath.endsWith(".json")) return "quiz";
  if (relPath.includes("/flashcards/") && relPath.endsWith(".json")) return "flashcards";
  if (relPath.includes("/guides/") && relPath.endsWith(".json")) return "guide";
  return "media";
}

function walkFiles(baseDir: string, rootDir: string): string[] {
  const absDir = path.join(rootDir, baseDir);
  if (!fs.existsSync(absDir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    const rel = path.posix.join(baseDir, entry.name);
    if (rel === LOCKFILE_REL) continue;
    if (entry.isDirectory()) {
      out.push(...walkFiles(rel, rootDir));
    } else if (entry.isFile()) {
      out.push(rel);
    }
  }
  return out;
}

export function buildLockfile(rootDir: string, normalizerVersion = NORMALIZER_VERSION): Lockfile {
  const relFiles = LOCKED_ROOTS.flatMap((root) => walkFiles(root, rootDir)).sort();
  const files: Record<string, LockEntry> = {};
  for (const rel of relFiles) {
    const buf = fs.readFileSync(path.join(rootDir, rel));
    files[rel] = {
      sha256: sha256Buffer(buf),
      normalizerVersion,
      kind: inferLockKind(rel),
      bytes: buf.byteLength,
    };
  }
  return { version: 1, files };
}

export function writeLockfile(rootDir: string, normalizerVersion = NORMALIZER_VERSION): Lockfile {
  const lock = buildLockfile(rootDir, normalizerVersion);
  const absPath = path.join(rootDir, LOCKFILE_REL);
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, `${JSON.stringify(lock, null, 2)}\n`, "utf8");
  return lock;
}

export interface LockVerifyResult {
  ok: boolean;
  mismatches: string[];
  missing: string[];
  unlocked: string[];
}

export function verifyLockfile(rootDir: string): LockVerifyResult {
  const absPath = path.join(rootDir, LOCKFILE_REL);
  if (!fs.existsSync(absPath)) {
    return { ok: false, mismatches: [], missing: [LOCKFILE_REL], unlocked: [] };
  }
  const expected = lockfileSchema.parse(JSON.parse(fs.readFileSync(absPath, "utf8")));
  const actual = buildLockfile(rootDir);

  const mismatches: string[] = [];
  const missing: string[] = [];
  const unlocked: string[] = [];

  for (const [rel, exp] of Object.entries(expected.files)) {
    const act = actual.files[rel];
    if (!act) {
      missing.push(rel);
    } else if (act.sha256 !== exp.sha256) {
      mismatches.push(rel);
    }
  }
  for (const rel of Object.keys(actual.files)) {
    if (!(rel in expected.files)) unlocked.push(rel);
  }

  return {
    ok: mismatches.length === 0 && missing.length === 0 && unlocked.length === 0,
    mismatches,
    missing,
    unlocked,
  };
}
