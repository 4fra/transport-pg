import type { APIRoute } from "astro";
import { loadCatalog, loadChangelog, loadShorts } from "../lib/catalog.js";
import { escapeXml } from "../lib/seo.js";

export const GET: APIRoute = ({ site }) => {
  const base = (site?.toString() ?? "https://transport.404fra.pl").replace(/\/$/, "");
  const catalog = loadCatalog();
  const shorts = loadShorts().items;
  const changelog = loadChangelog();
  const latestDate = changelog.entries[0]?.date ?? "2026-12-31";
  const urlDates = new Map<string, string>();

  const add = (url: string, lastmod = latestDate) => {
    const prev = urlDates.get(url);
    if (!prev || lastmod > prev) urlDates.set(url, lastmod);
  };

  add(`${base}/`, latestDate);
  add(`${base}/shorts`, shorts[0]?.publishedAt ?? latestDate);
  add(`${base}/podcasty`, latestDate);
  add(`${base}/radar`, latestDate);
  add(`${base}/propozycje`, latestDate);

  for (const sem of catalog.semesters) {
    for (const subj of sem.subjects) {
      add(`${base}/${sem.slug}/${subj.slug}`, latestDate);
      if (subj.slug === "matematyka" || subj.slug === "fizyka") {
        add(`${base}/${sem.slug}/${subj.slug}/dzis`, latestDate);
      }
      for (const mod of subj.modules) {
        add(`${base}/${sem.slug}/${subj.slug}/${mod.slug}`, latestDate);
        if (mod.interactiveReportPath) {
          add(`${base}${mod.interactiveReportPath}`, latestDate);
        }
      }
    }
  }
  add(`${base}/reports/s1/podstawy-logistyki/logistyka-po-ludzku.html`, "2026-12-30");

  for (const s of shorts) {
    add(`${base}/shorts/${s.id}`, s.publishedAt);
  }

  const rows = [...urlDates.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([u, d]) => `  <url><loc>${escapeXml(u)}</loc><lastmod>${escapeXml(d)}</lastmod></url>`);

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...rows,
    "</urlset>",
    "",
  ].join("\n");

  return new Response(body, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
