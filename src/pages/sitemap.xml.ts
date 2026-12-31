import type { APIRoute } from "astro";
import { loadCatalog } from "../lib/catalog.js";

export const GET: APIRoute = ({ site }) => {
  const base = (site?.toString() ?? "https://transport.404fra.pl").replace(/\/$/, "");
  const catalog = loadCatalog();
  const urls = new Set<string>([`${base}/`, `${base}/shorts`, `${base}/podcasty`, `${base}/radar`, `${base}/propozycje`]);

  for (const sem of catalog.semesters) {
    for (const subj of sem.subjects) {
      urls.add(`${base}/${sem.slug}/${subj.slug}`);
      if (subj.slug === "matematyka" || subj.slug === "fizyka") {
        urls.add(`${base}/${sem.slug}/${subj.slug}/dzis`);
      }
      for (const mod of subj.modules) {
        urls.add(`${base}/${sem.slug}/${subj.slug}/${mod.slug}`);
        if (mod.interactiveReportPath) {
          urls.add(`${base}${mod.interactiveReportPath}`);
        }
      }
    }
  }
  urls.add(`${base}/reports/s1/podstawy-logistyki/logistyka-po-ludzku.html`);

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...[...urls].sort().map((u) => `  <url><loc>${u}</loc></url>`),
    "</urlset>",
    "",
  ].join("\n");

  return new Response(body, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
