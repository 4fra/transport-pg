import type { APIRoute } from "astro";
import { loadShorts } from "../lib/catalog.js";
import { escapeXml } from "../lib/seo.js";

export const GET: APIRoute = ({ site }) => {
  const base = (site?.toString() ?? "https://transport.404fra.pl").replace(/\/$/, "");
  const shorts = loadShorts().items;

  const entries = shorts.map((s) => {
    const pageUrl = escapeXml(`${base}/shorts/${s.id}`);
    const thumb = escapeXml(`${base}${s.posterPath}`);
    const content = escapeXml(`${base}${s.videoPath}`);
    const title = escapeXml(`${s.title} (${s.subjectTitle})`);
    const desc = escapeXml(s.summary);
    const dur = Math.max(1, Math.round(s.durationSec));
    const pub = escapeXml(`${s.publishedAt}T08:00:00+01:00`);
    return [
      "  <url>",
      `    <loc>${pageUrl}</loc>`,
      "    <video:video>",
      `      <video:thumbnail_loc>${thumb}</video:thumbnail_loc>`,
      `      <video:title>${title}</video:title>`,
      `      <video:description>${desc}</video:description>`,
      `      <video:content_loc>${content}</video:content_loc>`,
      `      <video:duration>${dur}</video:duration>`,
      `      <video:publication_date>${pub}</video:publication_date>`,
      "      <video:family_friendly>yes</video:family_friendly>",
      "    </video:video>",
      "  </url>",
    ].join("\n");
  });

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">',
    ...entries,
    "</urlset>",
    "",
  ].join("\n");

  return new Response(body, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
