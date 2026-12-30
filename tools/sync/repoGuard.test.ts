import { describe, expect, it } from "vitest";
import { findForbiddenTrackedPaths } from "./repoGuard.js";

describe("repoGuard", () => {
  it("flags openspec, .openspec*, staging, and .agent(s) paths", () => {
    const tracked = [
      "package.json",
      "src/schemas/content.ts",
      "openspec/specs/portal-core/spec.md",
      ".openspec-store/store.yaml",
      "staging/fizyka--kinematyka.html",
      ".agents/skills/publish/SKILL.md",
    ];
    expect(findForbiddenTrackedPaths(tracked)).toEqual([
      "openspec/specs/portal-core/spec.md",
      ".openspec-store/store.yaml",
      "staging/fizyka--kinematyka.html",
      ".agents/skills/publish/SKILL.md",
    ]);
  });

  it("allows clean repository paths", () => {
    expect(findForbiddenTrackedPaths(["package.json", "content/catalog.yaml", "tools/sync/cli.ts"])).toEqual([]);
  });
});
