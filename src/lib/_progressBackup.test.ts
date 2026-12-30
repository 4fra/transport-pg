import { describe, expect, it } from "vitest";
import { collectProgressBackup, parseProgressBackup } from "./_progressBackup.js";

describe("progressBackup JSON export and import", () => {
  it("exports only tpg:* keys with schema version", () => {
    const snap = collectProgressBackup(
      [
        ["tpg:mastery", '{"a":1}'],
        ["tpg:arena:s1/matematyka", '{"records":{}}'],
        ["other:secret", "ignore-me"],
      ],
      "2026-12-30T22:00:00Z",
    );
    expect(snap.version).toBe(1);
    expect(Object.keys(snap.keys)).toEqual(["tpg:mastery", "tpg:arena:s1/matematyka"]);
  });

  it("rejects invalid JSON or wrong version and strips non-tpg keys on import", () => {
    expect(parseProgressBackup("{bad")).toBeNull();
    expect(parseProgressBackup('{"version":2,"keys":{}}')).toBeNull();
    const ok = parseProgressBackup(
      JSON.stringify({
        version: 1,
        exportedAt: "2026-12-30T22:00:00Z",
        keys: { "tpg:done": '{"x":true}', evil: "nope" },
      }),
    );
    expect(ok).toEqual({ "tpg:done": '{"x":true}' });
  });
});
