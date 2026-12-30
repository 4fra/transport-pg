import { spawnSync } from "node:child_process";
import type { ProblemSet } from "../../src/schemas/content.js";

export interface SympyProblemResult {
  id: string;
  ok: boolean;
  error?: string;
}

export function verifyScriptWithSympy(script: string, timeoutMs = 5000): { ok: boolean; error?: string } {
  const pythonBin = process.env.PYTHON_BIN ?? "python3";
  const wrapped = `import sympy as sp\n${script}\n`;
  const res = spawnSync(pythonBin, ["-I", "-c", wrapped], {
    encoding: "utf8",
    timeout: timeoutMs,
    maxBuffer: 256 * 1024,
  });

  if (res.error) {
    return { ok: false, error: res.error.message };
  }
  if (res.status !== 0) {
    const stderr = (res.stderr || res.stdout || "").trim().slice(0, 300);
    return { ok: false, error: stderr || `exit ${res.status}` };
  }
  return { ok: true };
}

export function verifyProblemSet(problemSet: ProblemSet): SympyProblemResult[] {
  const results: SympyProblemResult[] = [];
  for (const problem of problemSet.problems) {
    if (!problem.verificationPy) continue;
    const outcome = verifyScriptWithSympy(problem.verificationPy);
    results.push({ id: problem.id, ok: outcome.ok, error: outcome.error });
  }
  return results;
}
