function escapeHtml(raw) {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function replaceMeta(html, attr, key, value) {
  const safe = escapeHtml(value);
  const re = new RegExp(`(<meta\\s+${attr}="${key}"\\s+content=")[^"]*(")`, "i");
  return html.replace(re, `$1${safe}$2`);
}

export function injectShortOg(html, short, publicOrigin) {
  const base = String(publicOrigin || "https://transport.404fra.pl").replace(/\/$/, "");
  const title = `${short.title} (${short.subjectTitle}) | Transport PG`;
  const desc = short.summary;
  const url = `${base}/shorts/${short.id}`;
  const poster = `${base}${short.posterPath}`;

  let out = html.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  out = replaceMeta(out, "name", "description", desc);
  out = replaceMeta(out, "property", "og:title", title);
  out = replaceMeta(out, "property", "og:description", desc);
  out = replaceMeta(out, "property", "og:type", "video.other");
  out = replaceMeta(out, "property", "og:url", url);
  out = replaceMeta(out, "property", "og:image", poster);
  out = replaceMeta(out, "property", "og:image:secure_url", poster);
  out = replaceMeta(out, "property", "og:image:type", "image/webp");
  out = replaceMeta(out, "property", "og:image:width", "720");
  out = replaceMeta(out, "property", "og:image:height", "1280");
  out = replaceMeta(out, "property", "og:image:alt", title);
  out = replaceMeta(out, "name", "twitter:title", title);
  out = replaceMeta(out, "name", "twitter:description", desc);
  out = replaceMeta(out, "name", "twitter:image", poster);
  out = replaceMeta(out, "name", "twitter:image:alt", title);
  return out;
}
