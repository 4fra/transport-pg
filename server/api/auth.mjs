import crypto from "node:crypto";
import {
  checkRateLimit,
  formatCookie,
  hashToken,
  parseCookies,
  readJsonBody,
  sendJson,
} from "../middleware/guard.mjs";

const USER_COOKIE = "tpg_sess";
const NICK_RE = /^[a-zA-Z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ._-]{2,24}$/;
const SESSION_DAYS = 30;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, keyHex] = stored.split(":");
  const key = Buffer.from(keyHex, "hex");
  const derived = crypto.scryptSync(password, salt, key.length);
  return crypto.timingSafeEqual(key, derived);
}

export function generateRecoveryCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const seg = () =>
    Array.from(crypto.randomBytes(4))
      .map((b) => chars[b % chars.length])
      .join("");
  return `TPG-${seg()}-${seg()}-${seg()}`;
}

export function getAuthUser(req, db) {
  const cookies = parseCookies(req);
  const rawToken = cookies[USER_COOKIE];
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT u.id, u.nick, u.is_admin, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.kind = 'user'`,
    )
    .get(tokenHash);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
    return null;
  }
  return { id: row.id, nick: row.nick, isAdmin: Boolean(row.is_admin) };
}

function createUserSession(db, userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const now = new Date();
  const exp = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  db.prepare(
    "INSERT INTO sessions (token_hash, user_id, kind, expires_at, created_at) VALUES (?, ?, 'user', ?, ?)",
  ).run(tokenHash, userId, exp.toISOString(), now.toISOString());
  return token;
}

function isSecureReq(req) {
  return req.headers["x-forwarded-proto"] === "https";
}

export async function handleAuthRoute(req, res, pathname, { db, ipHash }) {
  const method = req.method || "GET";

  if (pathname === "/api/auth/me" && method === "GET") {
    const user = getAuthUser(req, db);
    sendJson(res, 200, { user });
    return true;
  }

  if (pathname === "/api/auth/register" && method === "POST") {
    if (!checkRateLimit("reg", ipHash, 6, 15 * 60_000)) {
      sendJson(res, 429, { error: "Zbyt wiele prób rejestracji. Spróbuj później." });
      return true;
    }
    const body = await readJsonBody(req, 8192);
    const nick = String(body.nick || "").trim();
    const password = String(body.password || "");
    if (!NICK_RE.test(nick)) {
      sendJson(res, 400, { error: "Nick: 2-24 znaki (litery, cyfry, . _ -, bez spacji)." });
      return true;
    }
    if (password.length < 6 || password.length > 128) {
      sendJson(res, 400, { error: "Hasło musi mieć min. 6 znaków." });
      return true;
    }
    const nickLower = nick.toLowerCase();
    const exists = db.prepare("SELECT 1 FROM users WHERE nick_lower = ?").get(nickLower);
    if (exists) {
      sendJson(res, 409, { error: "Ten nick jest już zajęty." });
      return true;
    }
    const recoveryCode = generateRecoveryCode();
    const now = new Date().toISOString();
    const ins = db
      .prepare(
        "INSERT INTO users (nick, nick_lower, password_hash, recovery_hash, is_admin, created_at) VALUES (?, ?, ?, ?, 0, ?)",
      )
      .run(nick, nickLower, hashPassword(password), hashPassword(recoveryCode), now);
    const userId = Number(ins.lastInsertRowid);
    const token = createUserSession(db, userId);
    sendJson(
      res,
      201,
      { user: { id: userId, nick, isAdmin: false }, recoveryCode },
      { "Set-Cookie": formatCookie(USER_COOKIE, token, { secure: isSecureReq(req) }) },
    );
    return true;
  }

  if (pathname === "/api/auth/login" && method === "POST") {
    if (!checkRateLimit("login", ipHash, 10, 15 * 60_000)) {
      sendJson(res, 429, { error: "Zbyt wiele prób logowania. Odczekaj 15 minut." });
      return true;
    }
    const body = await readJsonBody(req, 8192);
    const nickLower = String(body.nick || "").trim().toLowerCase();
    const password = String(body.password || "");
    const user = db
      .prepare("SELECT id, nick, password_hash, is_admin FROM users WHERE nick_lower = ?")
      .get(nickLower);
    if (!user || !verifyPassword(password, user.password_hash)) {
      sendJson(res, 401, { error: "Nieprawidłowy nick lub hasło." });
      return true;
    }
    const token = createUserSession(db, user.id);
    sendJson(
      res,
      200,
      { user: { id: user.id, nick: user.nick, isAdmin: Boolean(user.is_admin) } },
      { "Set-Cookie": formatCookie(USER_COOKIE, token, { secure: isSecureReq(req) }) },
    );
    return true;
  }

  if (pathname === "/api/auth/recover" && method === "POST") {
    if (!checkRateLimit("recover", ipHash, 5, 15 * 60_000)) {
      sendJson(res, 429, { error: "Zbyt wiele prób odzyskiwania. Odczekaj 15 minut." });
      return true;
    }
    const body = await readJsonBody(req, 8192);
    const nickLower = String(body.nick || "").trim().toLowerCase();
    const recoveryCode = String(body.recoveryCode || "").trim().toUpperCase();
    const newPassword = String(body.newPassword || "");
    if (newPassword.length < 6 || newPassword.length > 128) {
      sendJson(res, 400, { error: "Nowe hasło musi mieć min. 6 znaków." });
      return true;
    }
    const user = db
      .prepare("SELECT id, nick, recovery_hash, is_admin FROM users WHERE nick_lower = ?")
      .get(nickLower);
    if (!user || !verifyPassword(recoveryCode, user.recovery_hash)) {
      sendJson(res, 401, { error: "Nieprawidłowy nick lub kod odzyskiwania." });
      return true;
    }
    const nextCode = generateRecoveryCode();
    db.prepare("UPDATE users SET password_hash = ?, recovery_hash = ? WHERE id = ?").run(
      hashPassword(newPassword),
      hashPassword(nextCode),
      user.id,
    );
    db.prepare("DELETE FROM sessions WHERE user_id = ? AND kind = 'user'").run(user.id);
    const token = createUserSession(db, user.id);
    sendJson(
      res,
      200,
      { user: { id: user.id, nick: user.nick, isAdmin: Boolean(user.is_admin) }, recoveryCode: nextCode },
      { "Set-Cookie": formatCookie(USER_COOKIE, token, { secure: isSecureReq(req) }) },
    );
    return true;
  }

  if (pathname === "/api/auth/logout" && method === "POST") {
    const rawToken = parseCookies(req)[USER_COOKIE];
    if (rawToken) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(rawToken));
    sendJson(res, 200, { ok: true }, { "Set-Cookie": formatCookie(USER_COOKIE, "", { maxAgeSec: 0 }) });
    return true;
  }

  if (pathname === "/api/sync" && (method === "GET" || method === "PUT")) {
    const user = getAuthUser(req, db);
    if (!user) {
      sendJson(res, 401, { error: "Zaloguj się, aby synchronizować postęp." });
      return true;
    }
    if (method === "GET") {
      const row = db.prepare("SELECT payload_json, updated_at FROM user_sync WHERE user_id = ?").get(user.id);
      sendJson(res, 200, {
        keys: row ? JSON.parse(row.payload_json) : {},
        updatedAt: row?.updated_at || null,
      });
      return true;
    }
    const body = await readJsonBody(req, 262_144);
    const incoming = body && typeof body.keys === "object" && body.keys ? body.keys : null;
    if (!incoming) {
      sendJson(res, 400, { error: "Nieprawidłowy format synchronizacji." });
      return true;
    }
    const clean = {};
    for (const [k, v] of Object.entries(incoming)) {
      if (k.startsWith("tpg:") && typeof v === "string" && k.length <= 120 && v.length <= 65536) {
        clean[k] = v;
      }
    }
    const now = new Date().toISOString();
    db.prepare(
      "INSERT INTO user_sync (user_id, payload_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at",
    ).run(user.id, JSON.stringify(clean), now);
    sendJson(res, 200, { ok: true, count: Object.keys(clean).length, updatedAt: now });
    return true;
  }

  return false;
}
