import crypto from "node:crypto";

const RATE_BUCKETS = new Map();
let lastPrune = Date.now();

export function getClientIp(req) {
  const xff = req.headers["x-forwarded-for"];
  if (typeof xff === "string" && xff.trim()) {
    return xff.split(",")[0].trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

export function hashIp(ip, secret) {
  return crypto.createHmac("sha256", secret).update(String(ip)).digest("hex").slice(0, 32);
}

export function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

export function parseCookies(req) {
  const header = req.headers.cookie || "";
  const out = {};
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

export function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...extraHeaders,
  });
  res.end(body);
}

export async function readJsonBody(req, maxBytes = 65536) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      const err = new Error("Payload too large");
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error("Invalid JSON");
    err.statusCode = 400;
    throw err;
  }
}

export function checkRateLimit(bucket, key, limit, windowMs, now = Date.now()) {
  if (now - lastPrune > 60_000) {
    for (const [k, stamps] of RATE_BUCKETS.entries()) {
      const kept = stamps.filter((t) => now - t < 3_600_000);
      if (kept.length === 0) RATE_BUCKETS.delete(k);
      else RATE_BUCKETS.set(k, kept);
    }
    lastPrune = now;
  }
  const fullKey = `${bucket}:${key}`;
  const list = (RATE_BUCKETS.get(fullKey) || []).filter((t) => now - t < windowMs);
  if (list.length >= limit) {
    RATE_BUCKETS.set(fullKey, list);
    return false;
  }
  list.push(now);
  RATE_BUCKETS.set(fullKey, list);
  return true;
}

export function resetRateLimitsForTest() {
  RATE_BUCKETS.clear();
}

export function isBanned(db, ipHash) {
  const row = db.prepare("SELECT 1 FROM bans WHERE ip_hash = ?").get(ipHash);
  return Boolean(row);
}

const URL_RE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(ru|xyz|top|click|shop|vip|casino|bet|link|biz|info)\b)/i;
const FLOOD_RE = /(.)\1{8,}/;
const SEVERE_PROFANITY_RE = /\b(k[u*]rw|p[i*]erdol|ch[u*]j|skurwy|j[e*]ba[cćł]|wypi[e*]rdal)/i;

export function validateUserText(input, { min = 3, max = 500, blockUrls = true } = {}) {
  if (typeof input !== "string") return { ok: false, error: "Nieprawidłowy tekst." };
  const text = input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  if (text.length < min) return { ok: false, error: `Tekst jest za krótki (min. ${min} znaki).` };
  if (text.length > max) return { ok: false, error: `Tekst jest za długi (max. ${max} znaków).` };
  if (blockUrls && URL_RE.test(text)) {
    return { ok: false, error: "Linki są zablokowane ze względów bezpieczeństwa." };
  }
  if (FLOOD_RE.test(text)) {
    return { ok: false, error: "Wykryto powtarzające się znaki (spam)." };
  }
  if (SEVERE_PROFANITY_RE.test(text)) {
    return { ok: false, error: "Wykryto niedozwolone słownictwo." };
  }
  return { ok: true, value: text };
}

export function validateGuestNick(input) {
  if (typeof input !== "string") return { ok: false, error: "Podaj nick." };
  const nick = input.trim().slice(0, 24);
  if (!/^[a-zA-Z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ._ -]{2,24}$/.test(nick)) {
    return { ok: false, error: "Nick: 2-24 znaki (litery, cyfry, . _ -)." };
  }
  return { ok: true, value: nick };
}

export function isDuplicateComment(db, ipHash, shortId, body) {
  const cutoff = new Date(Date.now() - 10 * 60_000).toISOString();
  const row = db
    .prepare(
      "SELECT 1 FROM comments WHERE ip_hash = ? AND short_id = ? AND body = ? AND status != 'deleted' AND created_at >= ?",
    )
    .get(ipHash, shortId, body, cutoff);
  return Boolean(row);
}

const VALID_GUEST_MODES = new Set(["open", "queue", "accounts_only", "off"]);

export function getGuestMode(db) {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'guest_comments_mode'").get();
  return row && VALID_GUEST_MODES.has(row.value) ? row.value : "open";
}

export function setGuestMode(db, mode) {
  if (!VALID_GUEST_MODES.has(mode)) return false;
  db.prepare(
    "INSERT INTO settings (key, value) VALUES ('guest_comments_mode', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).run(mode);
  return true;
}

export function sanitizeActorKey(req, user, bodyDeviceId) {
  if (user) return `u:${user.id}`;
  const raw = String(bodyDeviceId || req.headers["x-device-id"] || "").trim();
  if (/^[a-zA-Z0-9_-]{8,64}$/.test(raw)) return `d:${raw}`;
  return null;
}

export function formatCookie(name, value, { maxAgeSec = 2592000, sameSite = "Lax", secure = false } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, "Path=/", "HttpOnly", `SameSite=${sameSite}`, `Max-Age=${maxAgeSec}`];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}
