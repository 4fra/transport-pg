import { describe, expect, it } from "vitest";
import { GEO_CONSTRUCTIONS, GEO_VISUAL_CARDS } from "./index.js";
import { renderGeoSvg, renderPrimitivesSvg } from "./svgBuilder.js";
import type { GeoStep } from "./types.js";

const SAMPLE_STEPS: GeoStep[] = [
  {
    title: "Dane",
    action: "Oś i punkt",
    tool: "Cienka",
    primitives: [
      { kind: "axis", x1: 20, y1: 100, x2: 300, y2: 100, label: "x12" },
      { kind: "pt", x: 100, y: 60, label: "A''" },
    ],
  },
  {
    title: "Odnosząca",
    action: "Linia pionowa",
    tool: "Cienka",
    primitives: [
      { kind: "line", x1: 100, y1: 60, x2: 100, y2: 150, style: "thin" },
      { kind: "line", x1: 180, y1: 40, x2: 180, y2: 140, style: "slope", label: "l'" },
    ],
  },
];

describe("geo svgBuilder & catalog", () => {
  it("highlights active step primitives and renders double-line slope", () => {
    const svg = renderGeoSvg(SAMPLE_STEPS, 1, { title: "Test" });
    expect(svg).toContain('data-geo-step="0"');
    expect(svg).toContain('data-geo-step="1"');
    expect(svg).toContain("var(--accent, #58a6ff)");
    expect(svg).toContain('data-geo-style="slope"');
    expect(svg).toContain("<polygon points=");
  });

  it("exports printable Step 0 sheet without leaking Step 1+ lines", () => {
    const svg = renderGeoSvg(SAMPLE_STEPS, 1, { printable: true, title: "Arkusz <test>" });
    expect(svg).toContain("#ffffff");
    expect(svg).toContain('data-geo-step="0"');
    expect(svg).not.toContain('data-geo-step="1"');
    expect(svg).not.toContain('data-geo-style="slope"');
    expect(svg).toContain("Arkusz &lt;test&gt;");
  });

  it("renders visual flashcard primitives cleanly", () => {
    const svg = renderPrimitivesSvg(SAMPLE_STEPS[0]!.primitives, { ariaLabel: "Karta" });
    expect(svg).toContain("<svg");
    expect(svg).toContain("x12");
  });

  it("ships 15 valid constructions and 12 visual cards with zero slop chars or interval word", () => {
    expect(GEO_CONSTRUCTIONS).toHaveLength(15);
    expect(GEO_VISUAL_CARDS).toHaveLength(12);
    const ids = new Set(GEO_CONSTRUCTIONS.map((c) => c.id));
    expect(ids.size).toBe(15);
    const blob = JSON.stringify({ GEO_CONSTRUCTIONS, GEO_VISUAL_CARDS });
    expect(blob).not.toMatch(/\u00b7|\u2014|\u2022/);
    expect(blob.toLowerCase()).not.toContain("interwał");
    expect(blob.toLowerCase()).not.toContain("interwal");
    for (const c of GEO_CONSTRUCTIONS) {
      expect(c.steps.length).toBeGreaterThanOrEqual(4);
      expect(c.moveZero.options.length).toBeGreaterThanOrEqual(3);
      expect(c.moveZero.correctIndex).toBeGreaterThanOrEqual(0);
      expect(c.moveZero.correctIndex).toBeLessThan(c.moveZero.options.length);
    }
  });
});
