import { describe, expect, it } from "vitest";
import { checkDarkTheme, checkKatexDelimiters, scanText } from "./sanitizer.js";

describe("sanitizer", () => {
  it("passes clean physics and math text", () => {
    const clean =
      "Rozważmy równię pochyłą o kącie $\\alpha$. Przyspieszenie wynosi $$a = g(\\sin\\alpha - \\mu\\cos\\alpha)$$.";
    expect(scanText("sample.json", clean, { checkMath: true, extraDenylist: [] })).toEqual([]);
  });

  it("blocks source file extensions, recording leaks, archive leaks, and URLs", () => {
    const samples = [
      "Opracowano na podstawie wykład.m4a",
      "Jak wspomniano z nagrania wykładu",
      "Prowadzący powiedział, że to ważne",
      "Typowe zadanie: kolokwium z 2024",
      "Zobacz notatki z zeszłych lat",
      "Wykorzystano materiał z pliku Fale.pdf",
      "Link: https://drive.google.com/drive/folders/abc",
      "Źródło: https://notebooklm.google.com/notebook/xyz",
    ];
    for (const s of samples) {
      const findings = scanText("bad.json", s, { extraDenylist: [] });
      expect(findings.length, `Expected block for: ${s}`).toBeGreaterThan(0);
    }
  });

  it("blocks external denylist entries without leaking the term in excerpt", () => {
    const findings = scanText("doc.md", "Tekst zawiera SecretSurname na stronie", {
      extraDenylist: ["SecretSurname"],
    });
    expect(findings).toEqual([
      { file: "doc.md", rule: "external-denylist", excerpt: "[redacted]" },
    ]);
  });

  it("detects unbalanced inline and block KaTeX delimiters", () => {
    expect(checkKatexDelimiters("Wzór $a + b = c")).toMatch(/inline/i);
    expect(checkKatexDelimiters("Wzór $$a + b = c")).toMatch(/block/i);
    expect(checkKatexDelimiters("Cena wynosi \\$5 oraz $x^2$")).toBeNull();
  });

  it("enforces dark theme on HTML reports", () => {
    const dark = `<!doctype html><html><head><style>:root { color-scheme: dark; --background: #0a101d; }</style></head><body></body></html>`;
    const light = `<!doctype html><html><head><style>:root { color-scheme: light; --background: #ffffff; }</style></head><body></body></html>`;
    expect(checkDarkTheme("dark.html", dark)).toEqual([]);
    expect(checkDarkTheme("light.html", light).length).toBeGreaterThan(0);
  });
});
