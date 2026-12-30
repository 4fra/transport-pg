export const NORMALIZER_VERSION = "1.0.0";
export const TOP_BAR_MARKER = "<!-- transport-pg-nav:v1 -->";

const TOP_BAR_END_MARKER = "<!-- /transport-pg-nav:v1 -->";

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function buildTopBarMarkup(meta: { backHref: string; subjectLabel: string; topicLabel: string }): string {
  const backHref = escapeHtml(meta.backHref);
  const subject = escapeHtml(meta.subjectLabel);
  const topic = escapeHtml(meta.topicLabel);

  return [
    TOP_BAR_MARKER,
    `<div data-transport-pg-nav="v1" style="position:sticky;top:0;z-index:9999;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 14px;background:#111;color:#f2f2f2;border-bottom:1px solid #333;font:600 13px/1.2 system-ui,-apple-system,Segoe UI,sans-serif;">`,
    `  <a href="${backHref}" style="color:#f2f2f2;text-decoration:none;white-space:nowrap;">← Transport PG / ${subject}</a>`,
    `  <span style="color:#b8b8b8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${topic}</span>`,
    `</div>`,
    TOP_BAR_END_MARKER,
  ].join("\n");
}

function stripExistingTopBar(html: string): string {
  const re = new RegExp(`\\n?${TOP_BAR_MARKER}[\\s\\S]*?${TOP_BAR_END_MARKER}\\n?`, "g");
  return html.replace(re, "");
}

export function injectTopBar(
  rawHtml: string,
  meta: { backHref: string; subjectLabel: string; topicLabel: string },
): string {
  const clean = stripExistingTopBar(rawHtml);
  const snippet = buildTopBarMarkup(meta);
  const bodyMatch = clean.match(/<body\b[^>]*>/i);
  if (bodyMatch && bodyMatch.index !== undefined) {
    const insertAt = bodyMatch.index + bodyMatch[0].length;
    return `${clean.slice(0, insertAt)}\n${snippet}\n${clean.slice(insertAt)}`;
  }
  return `${snippet}\n${clean}`;
}
