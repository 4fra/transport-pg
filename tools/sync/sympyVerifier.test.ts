import { describe, expect, it } from "vitest";
import { verifyProblemSet, verifyScriptWithSympy } from "./sympyVerifier.js";

describe("sympyVerifier", () => {
  it("passes valid symbolic physics verification", () => {
    const script = [
      "m, g, alpha, mu = sp.symbols('m g alpha mu', positive=True)",
      "a_expected = g * (sp.sin(alpha) - mu * sp.cos(alpha))",
      "a_derived = (m * g * sp.sin(alpha) - mu * m * g * sp.cos(alpha)) / m",
      "assert sp.simplify(a_derived - a_expected) == 0",
    ].join("\n");
    expect(verifyScriptWithSympy(script)).toEqual({ ok: true });
  });

  it("fails closed on mathematical mismatch", () => {
    const script = [
      "x = sp.Symbol('x')",
      "assert sp.simplify(sp.diff(x**2, x) - 3*x) == 0",
    ].join("\n");
    const res = verifyScriptWithSympy(script);
    expect(res.ok).toBe(false);
    expect(res.error).toContain("AssertionError");
  });

  it("verifies all problems carrying verificationPy in a problem set", () => {
    const results = verifyProblemSet({
      schemaVersion: 1,
      id: "kinematyka-test",
      title: "Test",
      topic: "kinematyka",
      problems: [
        {
          id: "p1",
          difficulty: 1,
          statementMd: "Oblicz pochodną $x^2$.",
          givenSymbols: [],
          formulasMd: [],
          hints: [],
          solutionStepsMd: ["$\\frac{d}{dx} x^2 = 2x$"],
          answerMd: "$2x$",
          verificationPy: "x = sp.Symbol('x')\nassert sp.diff(x**2, x) == 2*x",
        },
      ],
    });
    expect(results).toEqual([{ id: "p1", ok: true, error: undefined }]);
  });
});
