import { describe, expect, it } from "vitest";
import { hasPhysicsDiagram, PHYSICS_DIAGRAM_IDS, renderPhysicsDiagram } from "./diagrams.js";

describe("physics FBD SVG diagrams", () => {
  it("exposes all 10 planned FBD templates with clean accessible SVGs", () => {
    expect(PHYSICS_DIAGRAM_IDS.length).toBe(10);
    for (const id of PHYSICS_DIAGRAM_IDS) {
      expect(hasPhysicsDiagram(id)).toBe(true);
      const svg = renderPhysicsDiagram(id);
      expect(svg.startsWith("<svg "), `${id} must start with <svg`).toBe(true);
      expect(svg).toContain('viewBox="0 0 420 220"');
      expect(svg).toContain('role="img"');
      expect(svg).toMatch(/aria-label="[^"]{10,}"/);
      expect(svg).not.toContain("NaN");
      expect(svg).not.toContain("undefined");
      expect(svg).not.toContain("\u2014");
      expect(svg).not.toContain("\u00b7");
    }
  });

  it("returns empty string for unknown diagram IDs", () => {
    expect(hasPhysicsDiagram("does-not-exist")).toBe(false);
    expect(renderPhysicsDiagram("does-not-exist")).toBe("");
  });
});
