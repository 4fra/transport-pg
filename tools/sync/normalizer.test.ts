import { describe, expect, it } from "vitest";
import { sha256Buffer } from "./lockfile.js";
import { injectTopBar, TOP_BAR_MARKER } from "./normalizer.js";

describe("normalizer", () => {
  it("injects top-bar idempotently (identical SHA-256 across repeated runs)", () => {
    const raw = `<!doctype html><html lang="pl"><head><title>Kinematyka</title></head><body><main><h1>OK</h1></main></body></html>`;
    const meta = {
      backHref: "/s1/fizyka",
      subjectLabel: "Fizyka I",
      topicLabel: "Kinematyka",
    };

    const once = injectTopBar(raw, meta);
    const twice = injectTopBar(once, meta);

    expect(once).toContain(TOP_BAR_MARKER);
    expect(once).toContain('href="/s1/fizyka"');
    expect(twice).toBe(once);
    expect(sha256Buffer(Buffer.from(twice, "utf8"))).toBe(
      sha256Buffer(Buffer.from(once, "utf8")),
    );
  });

  it("escapes HTML special characters in labels", () => {
    const out = injectTopBar("<body>x</body>", {
      backHref: "/s1/fizyka",
      subjectLabel: "A & B",
      topicLabel: '<script>alert("x")</script>',
    });
    expect(out).toContain("A &amp; B");
    expect(out).not.toContain('<script>alert("x")</script>');
  });
});
