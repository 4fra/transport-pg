import { describe, expect, it } from "vitest";
import { renderTableCell } from "./katex.js";

describe("renderTableCell", () => {
  it("renders raw LaTeX formula cells with KaTeX", () => {
    const html = renderTableCell("v(t) = \\frac{dr}{dt}", true);
    expect(html).toContain("katex");
  });

  it("renders inline $...$ delimiters in any column", () => {
    const html = renderTableCell("Prędkość $v = s / t$", false);
    expect(html).toContain("katex");
    expect(html).toContain("Prędkość");
  });

  it("escapes plain Polish prose without KaTeX wrapping", () => {
    const html = renderTableCell("Zasada 7W <optymalizacja>", false);
    expect(html).not.toContain("katex");
    expect(html).toContain("&lt;optymalizacja&gt;");
  });
});
