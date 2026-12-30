import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { verifyLockfile, writeLockfile } from "./lockfile.js";

const tmpDirs: string[] = [];

afterEach(() => {
  for (const dir of tmpDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("lockfile", () => {
  it("detects clean state, 1-byte tampering, missing files, and unlocked files", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tp-lock-"));
    tmpDirs.push(dir);
    fs.mkdirSync(path.join(dir, "content"), { recursive: true });
    fs.mkdirSync(path.join(dir, "public/reports/s1/fizyka"), { recursive: true });

    const catPath = path.join(dir, "content/catalog.yaml");
    const repPath = path.join(dir, "public/reports/s1/fizyka/kinematyka.html");
    fs.writeFileSync(catPath, "version: 1\n", "utf8");
    fs.writeFileSync(repPath, "<!doctype html><body>ok</body>", "utf8");

    writeLockfile(dir);
    expect(verifyLockfile(dir)).toEqual({ ok: true, mismatches: [], missing: [], unlocked: [] });

    // Tamper 1 byte
    fs.writeFileSync(repPath, "<!doctype html><body>OK</body>", "utf8");
    expect(verifyLockfile(dir)).toEqual({
      ok: false,
      mismatches: ["public/reports/s1/fizyka/kinematyka.html"],
      missing: [],
      unlocked: [],
    });

    // Unlocked file
    fs.writeFileSync(path.join(dir, "content/extra.json"), "{}\n", "utf8");
    expect(verifyLockfile(dir).unlocked).toEqual(["content/extra.json"]);

    // Missing file
    fs.rmSync(catPath);
    expect(verifyLockfile(dir).missing).toEqual(["content/catalog.yaml"]);
  });
});
