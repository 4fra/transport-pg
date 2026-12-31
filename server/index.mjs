import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { handleApiRequest } from "./api/router.mjs";
import { injectShortOg } from "./_shortOg.mjs";
import { loadShortsIndex, openDatabase } from "./db.mjs";
import { getConfig } from "./env.mjs";
import { createRadarCache } from "./radarCache.mjs";
import { closeAllLiveClients } from "./services/liveEvents.mjs";
import { startTelegramBot } from "./services/telegramBot.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, "../dist");
const config = getConfig();
const MEDIA_DIR = config.mediaDir;
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const APP_VERSION = process.env.APP_VERSION || "0.2.0";
const DEFAULT_ICS_URL =
  "https://calendar.google.com/calendar/ical/9dd2867008ed58c9b35c0ad33af7d092348b888ce8ac50e9921affff1da6186b%40group.calendar.google.com/public/basic.ics";
const RADAR_ICS_URL = process.env.RADAR_ICS_URL || DEFAULT_ICS_URL;
const REFRESH_MS = Number(process.env.RADAR_REFRESH_MS || 15 * 60_000);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".ico": "image/x-icon",
  ".opus": "audio/ogg; codecs=opus",
  ".ogg": "audio/ogg",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".mp4": "video/mp4",
  ".pf_fragment": "application/octet-stream",
  ".pf_index": "application/octet-stream",
  ".pf_meta": "application/octet-stream",
  ".pagefind": "application/octet-stream",
};

const db = openDatabase(path.join(config.dataDir, "community.sqlite"));
const shortsIndex = loadShortsIndex(config.projectRoot);
const telegramBot = startTelegramBot({ db, config, shortsIndex });

const radar = createRadarCache({
  seedPath: path.join(DIST_DIR, "radar-seed.json"),
  icsUrl: RADAR_ICS_URL,
  refreshMs: REFRESH_MS,
});
radar.start();

function resolveStaticPath(urlPath) {
  let clean;
  try {
    clean = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  const normalized = path.posix.normalize(clean);
  if (normalized.includes("..")) return null;
  const candidate = path.join(DIST_DIR, normalized);
  if (!candidate.startsWith(DIST_DIR)) return null;
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  const asIndex = path.join(candidate, "index.html");
  if (fs.existsSync(asIndex) && fs.statSync(asIndex).isFile()) return asIndex;
  const asHtml = `${candidate}.html`;
  if (fs.existsSync(asHtml) && fs.statSync(asHtml).isFile()) return asHtml;
  return null;
}

const server = http.createServer(async (req, res) => {
  const method = req.method || "GET";
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (url.pathname.startsWith("/api/") && url.pathname !== "/api/radar.json") {
    await handleApiRequest(req, res, url, { db, config, shortsIndex });
    return;
  }

  if (method !== "GET" && method !== "HEAD") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Method Not Allowed");
    return;
  }

  if (url.pathname === "/health") {
    const st = radar.getStatus();
    const body = JSON.stringify({ status: "ok", version: APP_VERSION, shorts: shortsIndex.size, ...st });
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(method === "HEAD" ? undefined : body);
    return;
  }

  if (url.pathname === "/api/radar.json") {
    const body = JSON.stringify(radar.getSnapshot());
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=60" });
    res.end(method === "HEAD" ? undefined : body);
    return;
  }

  if (url.pathname === "/radar.ics") {
    res.writeHead(302, { Location: RADAR_ICS_URL });
    res.end();
    return;
  }

  if (url.pathname.startsWith("/media/")) {
    let rel;
    try { rel = decodeURIComponent(url.pathname.slice("/media/".length)); } catch { res.writeHead(400); res.end(); return; }
    const normRel = path.posix.normalize(rel).replace(/^\/+/, "");
    if (normRel === "_db" || normRel.startsWith("_db/") || normRel.includes("/_db/") || normRel.startsWith("..")) {
      res.writeHead(404);
      res.end();
      return;
    }
    const target = path.join(MEDIA_DIR, normRel);
    if (!target.startsWith(MEDIA_DIR) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }
    const stat = fs.statSync(target);
    const mime = MIME[path.extname(target).toLowerCase()] || "application/octet-stream";
    const range = req.headers.range;
    if (range) {
      const m = range.match(/bytes=(\d*)-(\d*)/);
      const start = m && m[1] ? Number(m[1]) : 0;
      const end = m && m[2] ? Math.min(Number(m[2]), stat.size - 1) : stat.size - 1;
      if (start >= stat.size || start > end) {
        res.writeHead(416, { "Content-Range": `bytes */${stat.size}` });
        res.end();
        return;
      }
      res.writeHead(206, {
        "Content-Type": mime,
        "Accept-Ranges": "bytes",
        "Content-Range": `bytes ${start}-${end}/${stat.size}`,
        "Content-Length": end - start + 1,
        "Cache-Control": "public, max-age=86400",
      });
      if (method === "HEAD") { res.end(); return; }
      fs.createReadStream(target, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, { "Content-Type": mime, "Accept-Ranges": "bytes", "Content-Length": stat.size, "Cache-Control": "public, max-age=86400" });
    if (method === "HEAD") { res.end(); return; }
    fs.createReadStream(target).pipe(res);
    return;
  }

  const filePath = resolveStaticPath(url.pathname);
  const securityHeaders = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "SAMEORIGIN",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline' https://analytics.404fra.pl; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; media-src 'self'; font-src 'self' data:; connect-src 'self' https://analytics.404fra.pl; frame-ancestors 'self'; base-uri 'self'",
  };
  if (!filePath) {
    const notFoundHtml = path.join(DIST_DIR, "404.html");
    if (fs.existsSync(notFoundHtml) && fs.statSync(notFoundHtml).isFile()) {
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...securityHeaders });
      if (method === "HEAD") { res.end(); return; }
      fs.createReadStream(notFoundHtml).pipe(res);
      return;
    }
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", ...securityHeaders });
    res.end("Not Found");
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME[ext] || "application/octet-stream";
  const immutable = url.pathname.startsWith("/_astro/") || url.pathname.startsWith("/katex/fonts/") || url.pathname.startsWith("/pagefind/");
  const cacheControl = immutable ? "public, max-age=31536000, immutable" : "public, max-age=0, must-revalidate";
  if ((url.pathname === "/shorts" || url.pathname === "/shorts/") && ext === ".html") {
    const ep = url.searchParams.get("ep");
    const shortItem = ep ? shortsIndex.get(ep) : null;
    if (shortItem) {
      const html = injectShortOg(fs.readFileSync(filePath, "utf8"), shortItem, config.publicOrigin);
      const buf = Buffer.from(html, "utf8");
      res.writeHead(200, { "Content-Type": mime, "Content-Length": buf.length, "Cache-Control": cacheControl, ...securityHeaders });
      res.end(method === "HEAD" ? undefined : buf);
      return;
    }
  }
  res.writeHead(200, { "Content-Type": mime, "Cache-Control": cacheControl, ...securityHeaders });
  if (method === "HEAD") { res.end(); return; }
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`transport-pg server v${APP_VERSION} listening on http://${HOST}:${PORT}`);
});

function shutdown() {
  closeAllLiveClients();
  telegramBot.stop();
  radar.stop();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
