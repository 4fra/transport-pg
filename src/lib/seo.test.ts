import { describe, expect, it } from "vitest";
import {
  buildLearningResourceJsonLd,
  buildPodcastSeriesJsonLd,
  buildShortVideoJsonLd,
  escapeXml,
  formatIsoDuration,
} from "./seo.js";

describe("SEO helpers", () => {
  it("escapes XML special characters safely", () => {
    expect(escapeXml(`Monge'a & "rzuty" <2D>`)).toBe("Monge&apos;a &amp; &quot;rzuty&quot; &lt;2D&gt;");
  });

  it("formats ISO-8601 durations correctly", () => {
    expect(formatIsoDuration(25)).toBe("PT25S");
    expect(formatIsoDuration(1020)).toBe("PT17M");
    expect(formatIsoDuration(4805)).toBe("PT1H20M5S");
  });

  it("builds valid VideoObject, PodcastSeries, and LearningResource JSON-LD", () => {
    const base = "https://transport.404fra.pl";
    const vid = buildShortVideoJsonLd(base, {
      id: "ep01_logistyka_7w",
      num: 1,
      subjectSlug: "podstawy-logistyki",
      subjectTitle: "Podstawy logistyki",
      title: "Zasada 7W",
      summary: "Siedem warunków dostawy.",
      durationSec: 28,
      videoPath: "/media/shorts/s1/ep01_logistyka_7w.mp4",
      posterPath: "/media/shorts/s1/ep01_logistyka_7w.webp",
      publishedAt: "2026-12-31",
    });
    expect(vid["@type"]).toBe("VideoObject");
    expect(vid.duration).toBe("PT28S");
    expect(vid.contentUrl).toBe(`${base}/media/shorts/s1/ep01_logistyka_7w.mp4`);

    const pod = buildPodcastSeriesJsonLd(
      base,
      [
        {
          id: "p1",
          src: "/media/audio/s1/p1.opus",
          title: "Odcinek 1",
          durationMin: 17,
          publishedAt: "2026-12-31",
          subjectSlug: "podstawy-logistyki",
          subjectTitle: "Podstawy logistyki",
          subjectHref: "/s1/podstawy-logistyki",
          semesterSlug: "s1",
        },
      ],
      17,
    );
    expect(pod["@type"]).toBe("PodcastSeries");
    expect((pod.hasPart as unknown[]).length).toBe(1);

    const lr = buildLearningResourceJsonLd({
      base,
      url: `${base}/s1/podstawy-logistyki/podstawy-i-zapasy`,
      title: "Podstawy i zapasy",
      description: "ABC-XYZ, EWZ i ROP.",
      subjectTitle: "Podstawy logistyki",
    });
    expect(lr["@type"]).toBe("LearningResource");
    expect(lr.inLanguage).toBe("pl");
  });
});
