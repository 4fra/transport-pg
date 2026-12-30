import { spawnSync } from "node:child_process";

const FORBIDDEN_PATTERNS: ReadonlyArray<RegExp> = [
  /^openspec(\/|$)/,
  /(^|\/)\.openspec/,
  /^staging(\/|$)/,
  /^media(\/|$)/,
  /^\.agent(\/|$)/,
  /^\.agents(\/|$)/,
];

export function findForbiddenTrackedPaths(trackedFiles: string[]): string[] {
  return trackedFiles.filter((file) =>
    FORBIDDEN_PATTERNS.some((pattern) => pattern.test(file)),
  );
}

export function verifyRepoClean(cwd = process.cwd()): { ok: boolean; violations: string[]; error?: string } {
  const res = spawnSync("git", ["ls-files"], { cwd, encoding: "utf8" });
  if (res.error) return { ok: false, violations: [], error: res.error.message };
  if (res.status !== 0) {
    return { ok: false, violations: [], error: res.stderr.trim() || `git exit ${res.status}` };
  }
  const tracked = res.stdout.split(/\r?\n/).filter(Boolean);
  const violations = findForbiddenTrackedPaths(tracked);
  return { ok: violations.length === 0, violations };
}
